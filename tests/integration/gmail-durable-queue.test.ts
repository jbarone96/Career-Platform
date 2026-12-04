import { randomUUID, createHash } from "node:crypto";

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

vi.mock("server-only", () => ({}));

const database = vi.hoisted(() => ({
  client: null as unknown,
}));

vi.mock("@/server/db/client", () => ({
  prisma: database.client,
}));

const enabled =
  process.env.RUN_DB_INTEGRATION_TESTS === "true";

let prisma: PrismaClient;

let sync: typeof import(
  "@/server/integrations/gmail/gmail.sync.repository"
);

let queue: typeof import(
  "@/server/integrations/gmail/gmail.queue.repository"
);

let createEmptySyncSummary: typeof import(
  "@/server/integrations/gmail/gmail.sync.types"
).createEmptySyncSummary;

let userId: string;
let integrationId: string;

const createdUserIds: string[] = [];

function hashToken(token: string) {
  return createHash("sha256")
    .update(token, "utf8")
    .digest("hex");
}

async function acquire() {
  return sync.acquireGmailSyncLease({
    userId,
    integrationId,
    trigger: "MANUAL",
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

async function getBatch(batchId: string) {
  return prisma.emailSyncBatch.findUniqueOrThrow({
    where: {
      id: batchId,
    },
  });
}

async function getIntegration() {
  return prisma.emailIntegration.findUniqueOrThrow({
    where: {
      id: integrationId,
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

async function expireLease() {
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
}

describe.skipIf(!enabled)(
  "Durable Gmail synchronization queue",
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
        if (!value) continue;

        const applicationUrl = new URL(value);

        if (
          applicationUrl.hostname.replace(
            "-pooler.",
            ".",
          ) ===
            testUrl.hostname.replace(
              "-pooler.",
              ".",
            ) &&
          applicationUrl.pathname ===
            testUrl.pathname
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

      database.client = prisma;

      sync = await import(
        "@/server/integrations/gmail/gmail.sync.repository"
      );

      queue = await import(
        "@/server/integrations/gmail/gmail.queue.repository"
      );

      const types = await import(
        "@/server/integrations/gmail/gmail.sync.types"
      );

      createEmptySyncSummary =
        types.createEmptySyncSummary;

      const user = await prisma.user.create({
        data: {
          name: "Durable Queue Test User",
          email:
            `durable-${randomUUID()}@example.invalid`,
        },
      });

      userId = user.id;
      createdUserIds.push(user.id);
    }, 30000);

    beforeEach(async () => {
      const email =
        `durable-${randomUUID()}@example.invalid`;

      const integration =
        await prisma.emailIntegration.create({
          data: {
            userId,
            provider: "GMAIL",
            status: "ACTIVE",
            email,
            providerAccountId: email,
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

    it("creates only one active durable batch", async () => {
      const lease = await acquire();

      const first = await createBatch(lease);
      const second = await createBatch(lease);

      expect(second.id).toBe(first.id);

      expect(
        await prisma.emailSyncBatch.count({
          where: {
            userId,
            integrationId,
            activeKey: "ACTIVE",
          },
        }),
      ).toBe(1);
    });

    it("persists discovery pages larger than 500 messages", async () => {
      const lease = await acquire();
      const batch = await createBatch(lease);

      const messageIds = Array.from(
        { length: 1201 },
        (_, index) => `message-${index}`,
      );

      const result =
        await queue.saveSyncDiscoveryPage({
          lease,
          batchId: batch.id,
          expectedPageToken: null,
          messageIds,
          nextPageToken: null,
          endHistoryId: "100500",
        });

      expect(result.inserted).toBe(1201);
      expect(result.duplicates).toBe(0);
      expect(result.discoveryComplete).toBe(true);

      expect(
        await prisma.emailSyncQueueItem.count({
          where: {
            batchId: batch.id,
          },
        }),
      ).toBe(1201);

      expect(
        (await getBatch(batch.id)).status,
      ).toBe("PROCESSING");
    });

    it("deduplicates messages across discovery pages", async () => {
      const lease = await acquire();
      const batch = await createBatch(lease);

      await queue.saveSyncDiscoveryPage({
        lease,
        batchId: batch.id,
        expectedPageToken: null,
        messageIds: ["a", "b", "c"],
        nextPageToken: "page-two",
      });

      const result =
        await queue.saveSyncDiscoveryPage({
          lease,
          batchId: batch.id,
          expectedPageToken: "page-two",
          messageIds: ["b", "c", "d"],
          nextPageToken: null,
          endHistoryId: "100500",
        });

      expect(result.inserted).toBe(1);
      expect(result.duplicates).toBe(2);

      expect(
        (await getItems(batch.id)).map(
          (item) => item.providerMessageId,
        ),
      ).toEqual(["a", "b", "c", "d"]);
    });

    it("resumes an interrupted discovery from its saved checkpoint", async () => {
      const firstLease = await acquire();
      const batch = await createBatch(firstLease);

      await queue.saveSyncDiscoveryPage({
        lease: firstLease,
        batchId: batch.id,
        expectedPageToken: null,
        messageIds: ["first-message"],
        nextPageToken: "resume-token",
      });

      await expireLease();

      const secondLease = await acquire();

      const resumed =
        await queue.getActiveSyncBatch(
          secondLease,
        );

      expect(resumed?.id).toBe(batch.id);

      expect(resumed?.nextPageToken).toBe(
        "resume-token",
      );

      await queue.saveSyncDiscoveryPage({
        lease: secondLease,
        batchId: batch.id,
        expectedPageToken: "resume-token",
        messageIds: ["second-message"],
        nextPageToken: null,
        endHistoryId: "100500",
      });

      expect(
        await getItems(batch.id),
      ).toHaveLength(2);
    });

    it("rejects a stale worker after lease recovery", async () => {
      const firstLease = await acquire();
      const batch = await createBatch(firstLease);

      await expireLease();

      await acquire();

      await expect(
        queue.saveSyncDiscoveryPage({
          lease: firstLease,
          batchId: batch.id,
          expectedPageToken: null,
          messageIds: ["stale-message"],
          nextPageToken: null,
          endHistoryId: "100500",
        }),
      ).rejects.toMatchObject({
        code: "LEASE_LOST",
      });

      expect(
        await getItems(batch.id),
      ).toHaveLength(0);
    });

    it("rejects an incorrect pagination checkpoint", async () => {
      const lease = await acquire();
      const batch = await createBatch(lease);

      await queue.saveSyncDiscoveryPage({
        lease,
        batchId: batch.id,
        expectedPageToken: null,
        messageIds: ["first-message"],
        nextPageToken: "correct-token",
      });

      await expect(
        queue.saveSyncDiscoveryPage({
          lease,
          batchId: batch.id,
          expectedPageToken: "incorrect-token",
          messageIds: ["invalid-message"],
          nextPageToken: null,
          endHistoryId: "100500",
        }),
      ).rejects.toThrow();

      expect(
        (await getBatch(batch.id)).nextPageToken,
      ).toBe("correct-token");

      expect(
        await getItems(batch.id),
      ).toHaveLength(1);
    });

    it("rejects pagination cycles across separate executions", async () => {
      const firstLease = await acquire();
      const batch = await createBatch(firstLease);

      await queue.saveSyncDiscoveryPage({
        lease: firstLease,
        batchId: batch.id,
        expectedPageToken: null,
        messageIds: ["first"],
        nextPageToken: "token-a",
      });

      await queue.saveSyncDiscoveryPage({
        lease: firstLease,
        batchId: batch.id,
        expectedPageToken: "token-a",
        messageIds: ["second"],
        nextPageToken: "token-b",
      });

      expect(
        (await getBatch(batch.id))
          .visitedPageTokenHashes,
      ).toContain(hashToken("token-a"));

      await expireLease();

      const secondLease = await acquire();

      await expect(
        queue.saveSyncDiscoveryPage({
          lease: secondLease,
          batchId: batch.id,
          expectedPageToken: "token-b",
          messageIds: ["must-not-persist"],
          nextPageToken: "token-a",
        }),
      ).rejects.toThrow();

      const persisted = await getBatch(batch.id);

      expect(persisted.nextPageToken).toBe(
        "token-b",
      );

      expect(
        await getItems(batch.id),
      ).toHaveLength(2);

      expect(
        (await getIntegration()).historyId,
      ).toBe("100000");
    });

    it("clears token history during a legitimate discovery restart", async () => {
      const lease = await acquire();
      const batch = await createBatch(lease);

      await queue.saveSyncDiscoveryPage({
        lease,
        batchId: batch.id,
        expectedPageToken: null,
        messageIds: ["first"],
        nextPageToken: "token-a",
      });

      await queue.saveSyncDiscoveryPage({
        lease,
        batchId: batch.id,
        expectedPageToken: "token-a",
        messageIds: ["second"],
        nextPageToken: "token-b",
      });

      await queue.restartSyncDiscovery({
        lease,
        batchId: batch.id,
        mode: "INCREMENTAL",
        startHistoryId: "100000",
        endHistoryId: null,
        windowStartAt: null,
        windowEndAt: null,
      });

      const restarted = await getBatch(batch.id);

      expect(restarted.nextPageToken).toBeNull();

      expect(
        restarted.visitedPageTokenHashes,
      ).toEqual([]);

      expect(
        await getItems(batch.id),
      ).toHaveLength(2);
    });

    it("prevents processing before all metadata is resolved", async () => {
      const lease = await acquire();
      const batch = await createBatch(lease);

      await queue.saveSyncDiscoveryPage({
        lease,
        batchId: batch.id,
        expectedPageToken: null,
        messageIds: ["first", "second"],
        nextPageToken: null,
        endHistoryId: "100500",
      });

      const items = await getItems(batch.id);

      await queue.markSyncQueueItemReady({
        lease,
        batchId: batch.id,
        itemId: items[0].id,
        receivedAt: new Date(),
      });

      const ready =
        await queue.listReadySyncQueueItems({
          lease,
          batchId: batch.id,
          limit: 100,
        });

      expect(ready).toHaveLength(0);
    });

    it("returns ready messages in chronological order", async () => {
      const lease = await acquire();
      const batch = await createBatch(lease);

      await queue.saveSyncDiscoveryPage({
        lease,
        batchId: batch.id,
        expectedPageToken: null,
        messageIds: ["a-newest", "b-oldest", "c-middle"],
        nextPageToken: null,
        endHistoryId: "100500",
      });

      const items = await getItems(batch.id);

      const timestamps: Record<string, Date> = {
        "a-newest": new Date("2026-12-03T12:00:00Z"),
        "b-oldest": new Date("2026-12-01T12:00:00Z"),
        "c-middle": new Date("2026-12-02T12:00:00Z"),
      };

      for (const item of items) {
        await queue.markSyncQueueItemReady({
          lease,
          batchId: batch.id,
          itemId: item.id,
          receivedAt:
            timestamps[item.providerMessageId],
        });
      }

      const ready =
        await queue.listReadySyncQueueItems({
          lease,
          batchId: batch.id,
          limit: 100,
        });

      expect(
        ready.map(
          (item) => item.providerMessageId,
        ),
      ).toEqual([
        "b-oldest",
        "c-middle",
        "a-newest",
      ]);
    });

    it("preserves failed queue items for retry", async () => {
      const lease = await acquire();
      const batch = await createBatch(lease);

      await queue.saveSyncDiscoveryPage({
        lease,
        batchId: batch.id,
        expectedPageToken: null,
        messageIds: ["retry-message"],
        nextPageToken: null,
        endHistoryId: "100500",
      });

      const [item] = await getItems(batch.id);

      await queue.recordSyncQueueAttempt({
        lease,
        batchId: batch.id,
        itemId: item.id,
      });

      await queue.recordSyncQueueItemFailure({
        lease,
        batchId: batch.id,
        itemId: item.id,
        errorCode: "GMAIL_REQUEST_FAILED",
      });

      const [persisted] =
        await getItems(batch.id);

      expect(persisted.status).toBe("PENDING");
      expect(persisted.attemptCount).toBe(1);

      expect(persisted.lastErrorCode).toBe(
        "GMAIL_REQUEST_FAILED",
      );

      const pending =
        await queue.listPendingSyncQueueItems({
          lease,
          batchId: batch.id,
          limit: 100,
        });

      expect(pending).toHaveLength(1);
      expect(pending[0].id).toBe(item.id);
    });

    it("rejects premature history cursor advancement", async () => {
      const lease = await acquire();
      const batch = await createBatch(lease);

      await queue.saveSyncDiscoveryPage({
        lease,
        batchId: batch.id,
        expectedPageToken: null,
        messageIds: ["unprocessed-message"],
        nextPageToken: null,
        endHistoryId: "100500",
      });

      await expect(
        sync.completeGmailSync({
          lease,
          batchId: batch.id,
          mode: "INCREMENTAL",
          summary: createEmptySyncSummary(30),
          endHistoryId: "100500",
        }),
      ).rejects.toThrow();

      expect(
        (await getIntegration()).historyId,
      ).toBe("100000");

      expect(
        (await getBatch(batch.id)).status,
      ).toBe("PROCESSING");
    });

    it("atomically completes a fully resolved batch", async () => {
      const lease = await acquire();
      const batch = await createBatch(lease);

      await queue.saveSyncDiscoveryPage({
        lease,
        batchId: batch.id,
        expectedPageToken: null,
        messageIds: ["ignored-message"],
        nextPageToken: null,
        endHistoryId: "100500",
      });

      const [item] = await getItems(batch.id);

      await queue.markSyncQueueItemTerminal({
        lease,
        batchId: batch.id,
        itemId: item.id,
        status: "IGNORED",
      });

      const completion =
        await queue.getSyncBatchCompletion(
          lease,
          batch.id,
        );

      expect(completion.complete).toBe(true);
      expect(completion.endHistoryId).toBe("100500");

      const summary = createEmptySyncSummary(30);

      summary.matchedMessages = 1;
      summary.ignored = 1;

      await sync.completeGmailSync({
        lease,
        batchId: batch.id,
        mode: "INCREMENTAL",
        summary,
        endHistoryId: "100500",
      });

      const completed = await getBatch(batch.id);
      const integration = await getIntegration();

      expect(completed.status).toBe("COMPLETED");
      expect(completed.activeKey).toBeNull();
      expect(completed.completedAt).not.toBeNull();

      expect(integration.historyId).toBe("100500");
      expect(integration.syncLeaseId).toBeNull();

      const run =
        await prisma.emailSyncRun.findUniqueOrThrow({
          where: {
            id: lease.runId,
          },
        });

      expect(run.status).toBe("COMPLETED");
    });
  },
);