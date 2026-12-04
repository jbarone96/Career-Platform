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

const APP_ORIGIN = "http://localhost:3000";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  database: null as unknown,
  getCurrentUser: vi.fn(),
  backgroundEnabled: vi.fn(),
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

vi.mock(
  "@/server/jobs/gmail-jobs.config",
  async (importOriginal) => {
    const actual = await importOriginal<
      typeof import(
        "@/server/jobs/gmail-jobs.config"
      )
    >();

    return {
      ...actual,
      isGmailBackgroundSyncEnabled:
        mocks.backgroundEnabled,
    };
  },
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

let preferences: typeof import(
  "@/app/api/integrations/gmail/preferences/route"
).PATCH;

let getStatus: typeof import(
  "@/app/api/integrations/gmail/status/route"
).GET;

let userId: string;
let secondUserId: string;
let integrationId: string;
let secondIntegrationId: string;

const createdUserIds: string[] = [];

function normalizeDatabaseUrl(value: string) {
  const url = new URL(value);

  return (
    url.hostname.replace("-pooler.", ".") +
    url.pathname
  );
}

async function createIntegration(ownerId: string) {
  const email =
    `gmail-management-${randomUUID()}@example.invalid`;

  return prisma.emailIntegration.create({
    data: {
      userId: ownerId,
      provider: "GMAIL",
      providerAccountId: email,
      email,

      status: "ACTIVE",

      encryptedAccessToken:
        "synthetic-secret-access-token",

      encryptedRefreshToken:
        "synthetic-secret-refresh-token",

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

async function updatePreference(
  autoSyncEnabled: boolean,
  id = integrationId,
  origin = APP_ORIGIN,
) {
  return preferences(
    new Request(
      `${APP_ORIGIN}/api/integrations/gmail/preferences`,
      {
        method: "PATCH",

        headers: {
          "Content-Type": "application/json",
          Origin: origin,
        },

        body: JSON.stringify({
          integrationId: id,
          autoSyncEnabled,
        }),
      },
    ),
  );
}

async function acquire(
  trigger: "MANUAL" | "SCHEDULED" = "MANUAL",
) {
  return sync.acquireGmailSyncLease({
    userId,
    integrationId,
    trigger,
  });
}

async function createDiscoveryBatch(
  trigger: "MANUAL" | "SCHEDULED" = "MANUAL",
) {
  const lease = await acquire(trigger);

  const batch =
    await queue.getOrCreateSyncBatch({
      lease,
      mode: "INCREMENTAL",
      startHistoryId: "100000",
    });

  return {
    lease,
    batch,
  };
}

async function readAccountStatus() {
  const response = await getStatus();

  expect(response.status).toBe(200);

  const data = await response.json();

  const account = data.integrations.find(
    (item: { id: string }) =>
      item.id === integrationId,
  );

  expect(account).toBeDefined();

  return {
    response,
    data,
    account,
  };
}

describe.skipIf(!enabled)(
  "Gmail synchronization management",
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

      const testUrl =
        new URL(connectionString);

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
            normalizeDatabaseUrl(
              connectionString,
            )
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

      const preferencesRoute = await import(
        "@/app/api/integrations/gmail/preferences/route"
      );

      preferences =
        preferencesRoute.PATCH;

      const statusRoute = await import(
        "@/app/api/integrations/gmail/status/route"
      );

      getStatus = statusRoute.GET;

      const user = await prisma.user.create({
        data: {
          name: "Gmail Management Test User",

          email:
            `management-${randomUUID()}@example.invalid`,
        },
      });

      userId = user.id;
      createdUserIds.push(user.id);

      const secondUser =
        await prisma.user.create({
          data: {
            name: "Gmail Management Isolation User",

            email:
              `management-isolation-${randomUUID()}@example.invalid`,
          },
        });

      secondUserId = secondUser.id;

      createdUserIds.push(
        secondUser.id,
      );
    }, 30000);

    beforeEach(async () => {
      vi.clearAllMocks();

      mocks.getCurrentUser.mockResolvedValue({
        id: userId,
      });

      mocks.backgroundEnabled.mockReturnValue(
        false,
      );

      // Remove only integrations belonging
      // to users created by this test suite.
      await prisma.emailIntegration.deleteMany({
        where: {
          userId: {
            in: createdUserIds,
          },
        },
      });

      const integration =
        await createIntegration(userId);

      integrationId = integration.id;

      const secondIntegration =
        await createIntegration(
          secondUserId,
        );

      secondIntegrationId =
        secondIntegration.id;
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

    // ---------------------------------------
    // Preference endpoint security
    // ---------------------------------------

    it("rejects unauthenticated preference updates", async () => {
      mocks.getCurrentUser.mockResolvedValue(
        null,
      );

      const response =
        await updatePreference(false);

      expect(response.status).toBe(401);

      expect(
        (await getIntegration())
          .autoSyncEnabled,
      ).toBe(true);
    });

    it("rejects preference updates from untrusted origins", async () => {
      const response =
        await updatePreference(
          false,
          integrationId,
          "https://untrusted.example.invalid",
        );

      expect(response.status).toBe(403);

      expect(
        (await getIntegration())
          .autoSyncEnabled,
      ).toBe(true);
    });

    it("rejects malformed and invalid preference payloads", async () => {
      const invalidBodies = [
        "{invalid-json",
        JSON.stringify({}),
        JSON.stringify({
          integrationId,
          autoSyncEnabled: "false",
        }),
        JSON.stringify({
          integrationId: "",
          autoSyncEnabled: false,
        }),
        JSON.stringify({
          integrationId,
          autoSyncEnabled: false,
          unexpectedField: true,
        }),
      ];

      for (const body of invalidBodies) {
        const response =
          await preferences(
            new Request(
              `${APP_ORIGIN}/api/integrations/gmail/preferences`,
              {
                method: "PATCH",

                headers: {
                  "Content-Type":
                    "application/json",

                  Origin: APP_ORIGIN,
                },

                body,
              },
            ),
          );

        expect(response.status).toBe(400);
      }

      expect(
        (await getIntegration())
          .autoSyncEnabled,
      ).toBe(true);
    });

    it("rejects cross-user preference updates", async () => {
      const response =
        await updatePreference(
          false,
          secondIntegrationId,
        );

      expect(response.status).toBe(404);

      expect(
        (
          await getIntegration(
            secondIntegrationId,
          )
        ).autoSyncEnabled,
      ).toBe(true);
    });

    it("rejects preference updates for disconnected accounts", async () => {
      await prisma.emailIntegration.update({
        where: {
          id: integrationId,
        },

        data: {
          status: "DISCONNECTED",
          autoSyncEnabled: false,
          encryptedAccessToken: null,
          encryptedRefreshToken: null,
        },
      });

      const response =
        await updatePreference(true);

      expect(response.status).toBe(409);

      expect(
        (await getIntegration())
          .autoSyncEnabled,
      ).toBe(false);
    });

    it("rejects preference updates when refresh credentials are missing", async () => {
      await prisma.emailIntegration.update({
        where: {
          id: integrationId,
        },

        data: {
          encryptedRefreshToken: null,
        },
      });

      const response =
        await updatePreference(false);

      expect(response.status).toBe(409);

      expect(
        (await getIntegration())
          .autoSyncEnabled,
      ).toBe(true);
    });

    // ---------------------------------------
    // Preference behavior
    // ---------------------------------------

    it("disables automatic synchronization without deleting credentials or history", async () => {
      const response =
        await updatePreference(false);

      expect(response.status).toBe(200);

      expect(
        await response.json(),
      ).toMatchObject({
        success: true,

        integration: {
          id: integrationId,
          autoSyncEnabled: false,
          nextSyncAt: null,
        },
      });

      const integration =
        await getIntegration();

      expect(
        integration.autoSyncEnabled,
      ).toBe(false);

      expect(
        integration.encryptedRefreshToken,
      ).toBe(
        "synthetic-secret-refresh-token",
      );

      expect(
        integration.historyId,
      ).toBe("100000");

      await expect(
        acquire("SCHEDULED"),
      ).rejects.toMatchObject({
        code: "AUTO_SYNC_DISABLED",
      });

      const manualLease =
        await acquire("MANUAL");

      expect(
        manualLease.trigger,
      ).toBe("MANUAL");
    });

    it("enables automatic synchronization and schedules the account", async () => {
      await prisma.emailIntegration.update({
        where: {
          id: integrationId,
        },

        data: {
          autoSyncEnabled: false,
          nextSyncAt: null,
        },
      });

      const before = Date.now();

      const response =
        await updatePreference(true);

      expect(response.status).toBe(200);

      const integration =
        await getIntegration();

      expect(
        integration.autoSyncEnabled,
      ).toBe(true);

      expect(
        integration.nextSyncAt,
      ).not.toBeNull();

      expect(
        integration.nextSyncAt!.getTime(),
      ).toBeGreaterThanOrEqual(before);

      expect(
        integration.nextSyncAt!.getTime(),
      ).toBeLessThanOrEqual(Date.now());
    });

    it("preserves retry backoff on repeated identical preference requests", async () => {
      const retryAt = new Date(
        Date.now() + 3600000,
      );

      await prisma.emailIntegration.update({
        where: {
          id: integrationId,
        },

        data: {
          autoSyncEnabled: true,
          nextSyncAt: retryAt,
          consecutiveSyncFailures: 3,
        },
      });

      const response =
        await updatePreference(true);

      expect(response.status).toBe(200);

      const integration =
        await getIntegration();

      expect(
        integration.nextSyncAt?.getTime(),
      ).toBe(retryAt.getTime());

      expect(
        integration.consecutiveSyncFailures,
      ).toBe(3);
    });

    it("preserves a future retry schedule when enabling automatic synchronization", async () => {
      const retryAt = new Date(
        Date.now() + 3600000,
      );

      await prisma.emailIntegration.update({
        where: {
          id: integrationId,
        },

        data: {
          autoSyncEnabled: false,
          nextSyncAt: retryAt,
          consecutiveSyncFailures: 3,
        },
      });

      const response =
        await updatePreference(true);

      expect(response.status).toBe(200);

      const integration =
        await getIntegration();

      expect(
        integration.autoSyncEnabled,
      ).toBe(true);

      expect(
        integration.nextSyncAt?.getTime(),
      ).toBe(retryAt.getTime());

      expect(
        integration.consecutiveSyncFailures,
      ).toBe(3);
    });

    // ---------------------------------------
    // Active synchronization safety
    // ---------------------------------------

    it("invalidates a scheduled worker when automatic synchronization is disabled", async () => {
      const lease =
        await acquire("SCHEDULED");

      const response =
        await updatePreference(false);

      expect(response.status).toBe(200);

      const integration =
        await getIntegration();

      expect(
        integration.syncLeaseId,
      ).toBeNull();

      expect(
        integration.syncLeaseExpiresAt,
      ).toBeNull();

      const run =
        await prisma.emailSyncRun.findUniqueOrThrow({
          where: {
            id: lease.runId,
          },
        });

      expect(run.status).toBe("FAILED");

      expect(run.errorCode).toBe(
        "AUTO_SYNC_DISABLED",
      );

      expect(
        run.completedAt,
      ).not.toBeNull();

      expect(
        run.durationMs,
      ).not.toBeNull();

      expect(
        run.durationMs!,
      ).toBeGreaterThanOrEqual(0);

      // A manual run can immediately acquire
      // a new lease.
      const manualLease =
        await acquire("MANUAL");

      expect(
        manualLease.leaseId,
      ).not.toBe(lease.leaseId);
    });

    it("preserves an active manual synchronization lease when automatic synchronization is disabled", async () => {
      const lease =
        await acquire("MANUAL");

      const response =
        await updatePreference(false);

      expect(response.status).toBe(200);

      const integration =
        await getIntegration();

      expect(
        integration.autoSyncEnabled,
      ).toBe(false);

      expect(
        integration.syncLeaseId,
      ).toBe(lease.leaseId);

      const run =
        await prisma.emailSyncRun.findUniqueOrThrow({
          where: {
            id: lease.runId,
          },
        });

      expect(run.status).toBe("RUNNING");

      const batch =
        await queue.getOrCreateSyncBatch({
          lease,
          mode: "INCREMENTAL",
          startHistoryId: "100000",
        });

      expect(batch.activeKey).toBe("ACTIVE");
    });

    it("preserves unfinished queue progress and rejects writes from disabled background workers", async () => {
      const { lease, batch } =
        await createDiscoveryBatch(
          "SCHEDULED",
        );

      await queue.saveSyncDiscoveryPage({
        lease,
        batchId: batch.id,
        expectedPageToken: null,
        messageIds: [
          "original-message-one",
          "original-message-two",
        ],
        nextPageToken:
          "synthetic-resume-token",
      });

      const response =
        await updatePreference(false);

      expect(response.status).toBe(200);

      const persisted =
        await prisma.emailSyncBatch.findUniqueOrThrow({
          where: {
            id: batch.id,
          },
        });

      expect(persisted.status).toBe(
        "DISCOVERING",
      );

      expect(persisted.activeKey).toBe(
        "ACTIVE",
      );

      expect(
        persisted.nextPageToken,
      ).toBe("synthetic-resume-token");

      await expect(
        queue.saveSyncDiscoveryPage({
          lease,
          batchId: batch.id,
          expectedPageToken:
            "synthetic-resume-token",
          messageIds: [
            "stale-worker-message",
          ],
          nextPageToken: null,
          endHistoryId: "100500",
        }),
      ).rejects.toThrow();

      expect(
        await prisma.emailSyncQueueItem.count({
          where: {
            userId,
            batchId: batch.id,
          },
        }),
      ).toBe(2);

      const manualLease =
        await acquire("MANUAL");

      const resumed =
        await queue.getActiveSyncBatch(
          manualLease,
        );

      expect(resumed?.id).toBe(batch.id);

      expect(
        resumed?.nextPageToken,
      ).toBe("synthetic-resume-token");
    });

    // ---------------------------------------
    // Status endpoint security
    // ---------------------------------------

    it("rejects unauthenticated status requests", async () => {
      mocks.getCurrentUser.mockResolvedValue(
        null,
      );

      const response =
        await getStatus();

      expect(response.status).toBe(401);
    });

    it("returns only integrations owned by the authenticated user", async () => {
      const { data } =
        await readAccountStatus();

      expect(data.connected).toBe(true);

      expect(
        data.integrations.map(
          (item: { id: string }) =>
            item.id,
        ),
      ).toEqual([integrationId]);

      expect(
        JSON.stringify(data),
      ).not.toContain(
        secondIntegrationId,
      );

      mocks.getCurrentUser.mockResolvedValue({
        id: secondUserId,
      });

      const secondResponse =
        await getStatus();

      expect(
        secondResponse.status,
      ).toBe(200);

      const secondData =
        await secondResponse.json();

      expect(
        secondData.integrations.map(
          (item: { id: string }) =>
            item.id,
        ),
      ).toEqual([secondIntegrationId]);
    });

    it("returns private non-cacheable status responses without exposing sensitive synchronization data", async () => {
      const { lease, batch } =
        await createDiscoveryBatch();

      await queue.saveSyncDiscoveryPage({
        lease,
        batchId: batch.id,
        expectedPageToken: null,
        messageIds: [
          "synthetic-private-message-id",
        ],
        nextPageToken:
          "synthetic-private-page-token",
      });

      const {
        response,
        data,
        account,
      } = await readAccountStatus();

      expect(
        response.headers.get(
          "cache-control",
        ),
      ).toContain("no-store");

      expect(
        response.headers.get(
          "cache-control",
        ),
      ).toContain("private");

      const serialized =
        JSON.stringify(data);

      for (const secret of [
        "synthetic-secret-access-token",
        "synthetic-secret-refresh-token",
        "synthetic-private-message-id",
        "synthetic-private-page-token",
        lease.leaseId,
      ]) {
        expect(
          serialized,
        ).not.toContain(secret);
      }

      for (const field of [
        "encryptedAccessToken",
        "encryptedRefreshToken",
        "tokenExpiresAt",
        "syncLeaseId",
        "syncLeaseExpiresAt",
        "historyId",
        "nextPageToken",
        "visitedPageTokenHashes",
        "providerMessageId",
        "errorMessage",
      ]) {
        expect(
          serialized,
        ).not.toContain(`"${field}"`);
      }

      expect(account.isSyncing).toBe(true);
    });

    // ---------------------------------------
    // Status and history accuracy
    // ---------------------------------------

    it("distinguishes global background availability from the account preference", async () => {
      mocks.backgroundEnabled.mockReturnValue(
        false,
      );

      const paused =
        await readAccountStatus();

      expect(
        paused.data.backgroundSyncEnabled,
      ).toBe(false);

      expect(
        paused.account.autoSyncEnabled,
      ).toBe(true);

      expect(
        paused.account.automaticSyncAvailable,
      ).toBe(false);

      mocks.backgroundEnabled.mockReturnValue(
        true,
      );

      const enabledStatus =
        await readAccountStatus();

      expect(
        enabledStatus.data
          .backgroundSyncEnabled,
      ).toBe(true);

      expect(
        enabledStatus.account
          .automaticSyncAvailable,
      ).toBe(true);

      await updatePreference(false);

      const disabledAccount =
        await readAccountStatus();

      expect(
        disabledAccount.account
          .autoSyncEnabled,
      ).toBe(false);

      expect(
        disabledAccount.account
          .automaticSyncAvailable,
      ).toBe(false);
    });

    it("returns only the ten most recent synchronization runs in descending order", async () => {
      const baseTime = Date.now();

      const runs = Array.from(
        { length: 12 },
        (_, index) => {
          const startedAt = new Date(
            baseTime -
              (12 - index) * 60000,
          );

          return {
            id: randomUUID(),
            userId,
            integrationId,
            leaseId: randomUUID(),

            trigger: "MANUAL" as const,
            mode: "INCREMENTAL" as const,
            status: "COMPLETED" as const,

            startedAt,

            completedAt: new Date(
              startedAt.getTime() + 1000,
            ),

            durationMs: 1000,
          };
        },
      );

      await prisma.emailSyncRun.createMany({
        data: runs,
      });

      await prisma.emailSyncRun.create({
        data: {
          userId: secondUserId,
          integrationId:
            secondIntegrationId,

          leaseId: randomUUID(),

          trigger: "MANUAL",
          mode: "INCREMENTAL",
          status: "COMPLETED",

          startedAt: new Date(),
        },
      });

      const { account } =
        await readAccountStatus();

      expect(
        account.syncHistory,
      ).toHaveLength(10);

      expect(
        account.syncHistory.map(
          (run: { id: string }) =>
            run.id,
        ),
      ).toEqual(
        runs
          .slice(-10)
          .reverse()
          .map((run) => run.id),
      );

      expect(
        account.syncHistory[0]
          .durationMs,
      ).toBe(1000);
    });

    it("accurately aggregates durable queue progress without exposing message identifiers", async () => {
      const { lease, batch } =
        await createDiscoveryBatch();

      await queue.saveSyncDiscoveryPage({
        lease,
        batchId: batch.id,
        expectedPageToken: null,

        messageIds: [
          "a-ignored",
          "b-ready",
          "c-pending",
          "d-pending",
        ],

        nextPageToken: null,
        endHistoryId: "100500",
      });

      const items =
        await prisma.emailSyncQueueItem.findMany({
          where: {
            userId,
            batchId: batch.id,
          },

          orderBy: {
            providerMessageId: "asc",
          },
        });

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

      const { account } =
        await readAccountStatus();

      expect(
        account.activeBatch,
      ).toMatchObject({
        id: batch.id,
        mode: "INCREMENTAL",
        status: "PROCESSING",

        progress: {
          pending: 2,
          ready: 1,
          processed: 0,
          ignored: 1,
          total: 4,
          remaining: 3,
        },
      });

      expect(
        JSON.stringify(account),
      ).not.toContain("a-ignored");
    });

    it("does not report expired leases or disconnected accounts as actively synchronizing", async () => {
      const lease = await acquire();

      const running =
        await readAccountStatus();

      expect(
        running.account.isSyncing,
      ).toBe(true);

      await prisma.emailIntegration.update({
        where: {
          id: integrationId,
        },

        data: {
          syncLeaseExpiresAt: new Date(
            Date.now() - 60000,
          ),
        },
      });

      const expired =
        await readAccountStatus();

      expect(
        expired.account.isSyncing,
      ).toBe(false);

      await prisma.emailIntegration.update({
        where: {
          id: integrationId,
        },

        data: {
          status: "DISCONNECTED",
          autoSyncEnabled: false,
          encryptedAccessToken: null,
          encryptedRefreshToken: null,

          // Deliberately simulate inconsistent
          // legacy lease state.
          syncLeaseId: lease.leaseId,

          syncLeaseExpiresAt: new Date(
            Date.now() + 60000,
          ),
        },
      });

      mocks.backgroundEnabled.mockReturnValue(
        true,
      );

      const disconnected =
        await readAccountStatus();

      expect(
        disconnected.data.connected,
      ).toBe(false);

      expect(
        disconnected.account.isSyncing,
      ).toBe(false);

      expect(
        disconnected.account
          .automaticSyncAvailable,
      ).toBe(false);
    });
  },
);