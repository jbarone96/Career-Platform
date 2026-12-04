import { randomUUID } from "node:crypto";

import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { loadEnvConfig } from "@next/env";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "@/generated/prisma/client";

import type {
  GmailSyncLease,
} from "@/server/integrations/gmail/gmail.sync.types";

const APP_ORIGIN = "http://localhost:3000";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  database: null as unknown,

  getCurrentUser: vi.fn(),

  getToken: vi.fn(),
  setCredentials: vi.fn(),
  getProfile: vi.fn(),
}));

vi.mock("@/server/db/client", () => ({
  prisma: mocks.database,
}));

vi.mock("@/server/auth/session", () => ({
  getCurrentUser: mocks.getCurrentUser,
}));

vi.mock("@/config/env", () => ({
  env: {
    NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  },
}));

vi.mock("@/server/security/encryption", () => ({
  encrypt: (value: string) =>
    `test-encrypted:${value}`,

  decrypt: (value: string) =>
    value.replace(/^test-encrypted:/, ""),
}));

vi.mock(
  "@/server/integrations/gmail/gmail.client",
  () => ({
    createGmailOAuthClient: () => ({
      getToken: mocks.getToken,
      setCredentials: mocks.setCredentials,
    }),

    createGmailClient: () => ({
      users: {
        getProfile: mocks.getProfile,
      },
    }),
  }),
);

const enabled =
  process.env.RUN_DB_INTEGRATION_TESTS === "true";

let prisma: PrismaClient;

let sync: typeof import(
  "@/server/integrations/gmail/gmail.sync.repository"
);

let queue: typeof import(
  "@/server/integrations/gmail/gmail.queue.repository"
);

let connectGmailAccount: typeof import(
  "@/server/integrations/gmail/gmail.auth"
).connectGmailAccount;

let disconnect: typeof import(
  "@/app/api/integrations/gmail/disconnect/route"
).POST;

let userId: string;
let secondUserId: string;

let integrationId: string;
let accountEmail: string;

const createdUserIds: string[] = [];

function normalizeDatabaseUrl(value: string) {
  const url = new URL(value);

  return (
    url.hostname.replace("-pooler.", ".") +
    url.pathname
  );
}

async function acquire() {
  return sync.acquireGmailSyncLease({
    userId,
    integrationId,
    trigger: "MANUAL",
  });
}

async function getIntegration(
  id = integrationId,
) {
  return prisma.emailIntegration.findUniqueOrThrow({
    where: {
      id,
    },
  });
}

async function getBatch(batchId: string) {
  return prisma.emailSyncBatch.findUniqueOrThrow({
    where: {
      id: batchId,
    },
  });
}

async function getItems(batchId: string) {
  return prisma.emailSyncQueueItem.findMany({
    where: {
      userId,
      batchId,
    },

    orderBy: {
      providerMessageId: "asc",
    },
  });
}

async function getRun(lease: GmailSyncLease) {
  return prisma.emailSyncRun.findUniqueOrThrow({
    where: {
      id: lease.runId,
    },
  });
}

async function createBatch(
  lease: GmailSyncLease,
) {
  return queue.getOrCreateSyncBatch({
    lease,
    mode: "INCREMENTAL",
    startHistoryId: "100000",
  });
}

async function disconnectAccount(
  id = integrationId,
  origin = APP_ORIGIN,
) {
  return disconnect(
    new Request(
      `${APP_ORIGIN}/api/integrations/gmail/disconnect`,
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
          Origin: origin,
        },

        body: JSON.stringify({
          integrationId: id,
        }),
      },
    ),
  );
}

function mockGoogleAccount(email: string) {
  mocks.getToken.mockResolvedValue({
    tokens: {
      access_token: `access-${randomUUID()}`,
      refresh_token: `refresh-${randomUUID()}`,

      expiry_date:
        Date.now() + 60 * 60 * 1000,

      scope:
        "https://www.googleapis.com/auth/gmail.readonly",
    },
  });

  mocks.getProfile.mockResolvedValue({
    data: {
      emailAddress: email,
      historyId: "200000",
    },
  });
}

async function reconnectAccount(
  email = accountEmail,
) {
  mockGoogleAccount(email);

  return connectGmailAccount(
    userId,
    "synthetic-oauth-code",
  );
}

describe.skipIf(!enabled)(
  "Gmail disconnect and reconnect lifecycle",
  () => {
    beforeAll(async () => {
      loadEnvConfig(process.cwd(), true);

      process.loadEnvFile(".env.local");

      const connectionString =
        process.env.TEST_DATABASE_URL;

      if (!connectionString) {
        throw new Error(
          "TEST_DATABASE_URL is required.",
        );
      }

      const testUrl = new URL(connectionString);

      if (
        !testUrl.hostname.startsWith(
          "ep-morning-moon-",
        )
      ) {
        throw new Error(
          "Unexpected test database endpoint.",
        );
      }

      for (const value of [
        process.env.DATABASE_URL,
        process.env.DIRECT_URL,
      ]) {
        if (
          value &&
          normalizeDatabaseUrl(value) ===
            normalizeDatabaseUrl(connectionString)
        ) {
          throw new Error(
            "Test database must not be the application database.",
          );
        }
      }

      prisma = new PrismaClient({
        adapter: new PrismaNeon({
          connectionString,
        }),
      });

      mocks.database = prisma;

      sync = await import(
        "@/server/integrations/gmail/gmail.sync.repository"
      );

      queue = await import(
        "@/server/integrations/gmail/gmail.queue.repository"
      );

      const auth = await import(
        "@/server/integrations/gmail/gmail.auth"
      );

      connectGmailAccount =
        auth.connectGmailAccount;

      const route = await import(
        "@/app/api/integrations/gmail/disconnect/route"
      );

      disconnect = route.POST;

      const user = await prisma.user.create({
        data: {
          name: "Gmail Lifecycle Test User",

          email:
            `lifecycle-${randomUUID()}@example.invalid`,
        },
      });

      userId = user.id;
      createdUserIds.push(user.id);

      const secondUser =
        await prisma.user.create({
          data: {
            name: "Gmail Lifecycle Isolation User",

            email:
              `lifecycle-isolation-${randomUUID()}@example.invalid`,
          },
        });

      secondUserId = secondUser.id;
      createdUserIds.push(secondUser.id);
    }, 30000);

    beforeEach(async () => {
      vi.clearAllMocks();

      mocks.getCurrentUser.mockResolvedValue({
        id: userId,
      });

      accountEmail =
        `gmail-lifecycle-${randomUUID()}@example.invalid`;

      const integration =
        await prisma.emailIntegration.create({
          data: {
            userId,
            provider: "GMAIL",
            providerAccountId: accountEmail,
            email: accountEmail,

            status: "ACTIVE",

            encryptedAccessToken:
              "test-encrypted:original-access",

            encryptedRefreshToken:
              "test-encrypted:original-refresh",

            tokenExpiresAt: new Date(
              Date.now() + 3600000,
            ),

            autoSyncEnabled: true,

            historyId: "100000",

            scopes: [
              "https://www.googleapis.com/auth/gmail.readonly",
            ],
          },
        });

      integrationId = integration.id;
    }, 15000);

    afterAll(async () => {
      if (!prisma) return;

      try {
        if (createdUserIds.length > 0) {
          await prisma.user.deleteMany({
            where: {
              id: {
                in: createdUserIds,
              },
            },
          });
        }
      } finally {
        await prisma.$disconnect();
      }
    }, 30000);

    it("removes credentials and disables automatic synchronization", async () => {
      await acquire();

      const response =
        await disconnectAccount();

      expect(response.status).toBe(200);

      expect(await response.json()).toMatchObject({
        success: true,
      });

      const integration =
        await getIntegration();

      expect(integration.status).toBe(
        "DISCONNECTED",
      );

      expect(
        integration.encryptedAccessToken,
      ).toBeNull();

      expect(
        integration.encryptedRefreshToken,
      ).toBeNull();

      expect(
        integration.tokenExpiresAt,
      ).toBeNull();

      expect(
        integration.autoSyncEnabled,
      ).toBe(false);

      expect(
        integration.syncLeaseId,
      ).toBeNull();

      expect(
        integration.syncLeaseExpiresAt,
      ).toBeNull();

      expect(
        integration.nextSyncAt,
      ).toBeNull();

      expect(integration.historyId).toBe(
        "100000",
      );
    });

    it("preserves an unfinished discovery batch and pagination checkpoint", async () => {
      const lease = await acquire();
      const batch = await createBatch(lease);

      await queue.saveSyncDiscoveryPage({
        lease,
        batchId: batch.id,
        expectedPageToken: null,
        messageIds: ["first", "second"],
        nextPageToken: "resume-token",
      });

      const response =
        await disconnectAccount();

      expect(response.status).toBe(200);

      const persisted =
        await getBatch(batch.id);

      expect(persisted.status).toBe(
        "DISCOVERING",
      );

      expect(persisted.activeKey).toBe(
        "ACTIVE",
      );

      expect(persisted.nextPageToken).toBe(
        "resume-token",
      );

      expect(persisted.startHistoryId).toBe(
        "100000",
      );

      expect(
        persisted.discoveryPages,
      ).toBe(1);

      expect(
        await getItems(batch.id),
      ).toHaveLength(2);
    });

    it("preserves partially processed queue items during disconnection", async () => {
      const lease = await acquire();
      const batch = await createBatch(lease);

      await queue.saveSyncDiscoveryPage({
        lease,
        batchId: batch.id,
        expectedPageToken: null,

        messageIds: [
          "a-ignored",
          "b-ready",
          "c-pending",
        ],

        nextPageToken: null,
        endHistoryId: "100500",
      });

      const items = await getItems(batch.id);

      await queue.markSyncQueueItemTerminal({
        lease,
        batchId: batch.id,
        itemId: items[0].id,
        status: "IGNORED",
      });

      await queue.markSyncQueueItemReady({
        lease,
        batchId: batch.id,
        itemId: items[1].id,
        receivedAt: new Date(),
      });

      const response =
        await disconnectAccount();

      expect(response.status).toBe(200);

      const persisted =
        await getBatch(batch.id);

      expect(persisted.status).toBe(
        "PROCESSING",
      );

      expect(persisted.activeKey).toBe(
        "ACTIVE",
      );

      expect(persisted.endHistoryId).toBe(
        "100500",
      );

      const persistedItems =
        await getItems(batch.id);

      expect(
        persistedItems.map(
          (item) => item.status,
        ),
      ).toEqual([
        "IGNORED",
        "READY",
        "PENDING",
      ]);

      expect(
        (await getIntegration()).historyId,
      ).toBe("100000");
    });

    it("closes interrupted synchronization runs with a recorded duration", async () => {
      const lease = await acquire();

      const response =
        await disconnectAccount();

      expect(response.status).toBe(200);

      const run = await getRun(lease);

      expect(run.status).toBe("FAILED");

      expect(run.errorCode).toBe(
        "ACCOUNT_DISCONNECTED",
      );

      expect(
        run.completedAt,
      ).not.toBeNull();

      expect(
        run.durationMs,
      ).not.toBeNull();

      expect(
        run.durationMs,
      ).toBeGreaterThanOrEqual(0);
    });

    it("prevents disconnected workers from writing additional queue items", async () => {
      const lease = await acquire();
      const batch = await createBatch(lease);

      const response =
        await disconnectAccount();

      expect(response.status).toBe(200);

      await expect(
        queue.saveSyncDiscoveryPage({
          lease,
          batchId: batch.id,
          expectedPageToken: null,
          messageIds: ["stale-worker-message"],
          nextPageToken: null,
          endHistoryId: "100500",
        }),
      ).rejects.toThrow();

      expect(
        await getItems(batch.id),
      ).toHaveLength(0);
    });

    it("reconnects the same account and resumes unfinished discovery", async () => {
      const originalLease = await acquire();

      const batch =
        await createBatch(originalLease);

      await queue.saveSyncDiscoveryPage({
        lease: originalLease,
        batchId: batch.id,
        expectedPageToken: null,
        messageIds: ["first-message"],
        nextPageToken: "resume-token",
      });

      const response =
        await disconnectAccount();

      expect(response.status).toBe(200);

      const reconnected =
        await reconnectAccount(
          accountEmail.toUpperCase(),
        );

      expect(reconnected.id).toBe(
        integrationId,
      );

      expect(reconnected.status).toBe(
        "ACTIVE",
      );

      expect(reconnected.historyId).toBe(
        "100000",
      );

      expect(
        reconnected.encryptedRefreshToken,
      ).not.toBeNull();

      const newLease = await acquire();

      expect(newLease.leaseId).not.toBe(
        originalLease.leaseId,
      );

      const resumed =
        await queue.getActiveSyncBatch(
          newLease,
        );

      expect(resumed?.id).toBe(batch.id);

      expect(resumed?.nextPageToken).toBe(
        "resume-token",
      );

      await queue.saveSyncDiscoveryPage({
        lease: newLease,
        batchId: batch.id,
        expectedPageToken: "resume-token",
        messageIds: ["second-message"],
        nextPageToken: null,
        endHistoryId: "100500",
      });

      expect(
        await getItems(batch.id),
      ).toHaveLength(2);

      expect(
        (await getBatch(batch.id)).status,
      ).toBe("PROCESSING");
    });

    it("does not automatically enable background synchronization after reconnecting", async () => {
      const response =
        await disconnectAccount();

      expect(response.status).toBe(200);

      const reconnected =
        await reconnectAccount();

      expect(
        reconnected.autoSyncEnabled,
      ).toBe(false);

      await expect(
        sync.acquireGmailSyncLease({
          userId,
          integrationId,
          trigger: "SCHEDULED",
        }),
      ).rejects.toMatchObject({
        code: "AUTO_SYNC_DISABLED",
      });

      const manualLease = await acquire();

      expect(manualLease.trigger).toBe(
        "MANUAL",
      );
    });

    it("keeps a different Gmail account isolated from unfinished synchronization state", async () => {
      const lease = await acquire();
      const batch = await createBatch(lease);

      await queue.saveSyncDiscoveryPage({
        lease,
        batchId: batch.id,
        expectedPageToken: null,
        messageIds: ["original-message"],
        nextPageToken: "original-token",
      });

      const response =
        await disconnectAccount();

      expect(response.status).toBe(200);

      const differentEmail =
        `different-${randomUUID()}@example.invalid`;

      const different =
        await reconnectAccount(
          differentEmail,
        );

      expect(different.id).not.toBe(
        integrationId,
      );

      expect(different.historyId).toBeNull();

      const differentLease =
        await sync.acquireGmailSyncLease({
          userId,
          integrationId: different.id,
          trigger: "MANUAL",
        });

      expect(
        await queue.getActiveSyncBatch(
          differentLease,
        ),
      ).toBeNull();

      expect(
        (await getIntegration()).status,
      ).toBe("DISCONNECTED");

      expect(
        (await getBatch(batch.id)).nextPageToken,
      ).toBe("original-token");

      expect(
        await getItems(batch.id),
      ).toHaveLength(1);
    });

    it("rejects cross-user disconnection attempts", async () => {
      const lease = await acquire();
      const batch = await createBatch(lease);

      mocks.getCurrentUser.mockResolvedValue({
        id: secondUserId,
      });

      const response =
        await disconnectAccount();

      expect(response.status).toBe(404);

      const integration =
        await getIntegration();

      expect(integration.status).toBe(
        "ACTIVE",
      );

      expect(integration.syncLeaseId).toBe(
        lease.leaseId,
      );

      expect(
        integration.encryptedRefreshToken,
      ).not.toBeNull();

      expect(
        (await getBatch(batch.id)).activeKey,
      ).toBe("ACTIVE");
    });

    it("rejects unauthenticated disconnection requests", async () => {
      mocks.getCurrentUser.mockResolvedValue(
        null,
      );

      const response =
        await disconnectAccount();

      expect(response.status).toBe(401);

      expect(
        (await getIntegration()).status,
      ).toBe("ACTIVE");
    });

    it("rejects disconnection requests from an untrusted origin", async () => {
      const response =
        await disconnectAccount(
          integrationId,
          "https://untrusted.example.invalid",
        );

      expect(response.status).toBe(403);

      expect(
        (await getIntegration()).status,
      ).toBe("ACTIVE");
    });

    it("invalidates the previous worker when an active account reconnects", async () => {
      const originalLease = await acquire();

      const batch =
        await createBatch(originalLease);

      await queue.saveSyncDiscoveryPage({
        lease: originalLease,
        batchId: batch.id,
        expectedPageToken: null,
        messageIds: ["original-message"],
        nextPageToken: "resume-token",
      });

      const reconnected =
        await reconnectAccount();

      expect(reconnected.id).toBe(
        integrationId,
      );

      expect(
        reconnected.syncLeaseId,
      ).toBeNull();

      const previousRun =
        await getRun(originalLease);

      expect(previousRun.status).toBe(
        "FAILED",
      );

      expect(previousRun.errorCode).toBe(
        "ACCOUNT_RECONNECTED",
      );

      const newLease = await acquire();

      await expect(
        queue.saveSyncDiscoveryPage({
          lease: originalLease,
          batchId: batch.id,
          expectedPageToken: "resume-token",
          messageIds: ["stale-message"],
          nextPageToken: null,
          endHistoryId: "100500",
        }),
      ).rejects.toMatchObject({
        code: "LEASE_LOST",
      });

      const resumed =
        await queue.getActiveSyncBatch(
          newLease,
        );

      expect(resumed?.id).toBe(batch.id);

      expect(resumed?.nextPageToken).toBe(
        "resume-token",
      );

      expect(
        await getItems(batch.id),
      ).toHaveLength(1);
    });
  },
);