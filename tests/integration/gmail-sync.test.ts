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

import type {
  ParsedGmailMessage,
} from "@/server/integrations/gmail/gmail.types";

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

let repository: typeof import(
  "@/server/integrations/gmail/gmail.sync.repository"
);

let createEmptySyncSummary: typeof import(
  "@/server/integrations/gmail/gmail.sync.types"
).createEmptySyncSummary;

let processEmail: typeof import(
  "@/server/email/processing/email.processor"
).processEmail;

let userId: string;
let secondUserId: string;
let integrationId: string;

const createdUserIds: string[] = [];

function normalizeDatabaseUrl(value: string) {
  const url = new URL(value);

  return (
    url.hostname.replace("-pooler.", ".") +
    url.pathname
  );
}

async function acquire(
  trigger: "MANUAL" | "SCHEDULED" = "MANUAL",
) {
  return repository.acquireGmailSyncLease({
    userId,
    integrationId,
    trigger,
  });
}

async function getIntegration() {
  return prisma.emailIntegration.findUniqueOrThrow({
    where: {
      userId_id: {
        userId,
        id: integrationId,
      },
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

function createMessage(): ParsedGmailMessage {
  const body = [
    "Company: Sync Test Technologies",
    "Position: Senior Software Engineer",
    "",
    "Thank you for applying.",
    "We have received your application.",
  ].join("\n");

  return {
    id: randomUUID(),
    threadId: randomUUID(),

    subject:
      "Application for Senior Software Engineer at Sync Test Technologies",

    senderName: "Sync Test Recruiting",
    senderEmail: "recruiting@example.invalid",

    body,
    snippet: body.slice(0, 200),

    receivedAt: new Date(),
  };
}

describe.skipIf(!enabled)(
  "Gmail synchronization infrastructure",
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

      database.client = prisma;

      repository = await import(
        "@/server/integrations/gmail/gmail.sync.repository"
      );

      const types = await import(
        "@/server/integrations/gmail/gmail.sync.types"
      );

      createEmptySyncSummary =
        types.createEmptySyncSummary;

      const processor = await import(
        "@/server/email/processing/email.processor"
      );

      processEmail = processor.processEmail;

      const user = await prisma.user.create({
        data: {
          name: "Synchronization Test User",
          email:
            `sync-test-${randomUUID()}@example.invalid`,
        },
      });

      userId = user.id;
      createdUserIds.push(user.id);

      const secondUser =
        await prisma.user.create({
          data: {
            name: "Synchronization Isolation User",
            email:
              `sync-isolation-${randomUUID()}@example.invalid`,
          },
        });

      secondUserId = secondUser.id;
      createdUserIds.push(secondUser.id);
    }, 30000);

    beforeEach(async () => {
      const email =
        `gmail-sync-${randomUUID()}@example.invalid`;

      const integration =
        await prisma.emailIntegration.create({
          data: {
            userId,
            provider: "GMAIL",
            status: "ACTIVE",
            email,
            providerAccountId: email,
            autoSyncEnabled: true,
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

    it("acquires a lease and creates a running sync record", async () => {
      const lease = await acquire();

      const integration =
        await getIntegration();

      const run = await getRun(lease);

      expect(integration.syncLeaseId)
        .toBe(lease.leaseId);

      expect(
        integration.syncLeaseExpiresAt?.getTime(),
      ).toBeGreaterThan(Date.now());

      expect(run.status).toBe("RUNNING");
      expect(run.trigger).toBe("MANUAL");
      expect(run.mode).toBe("FULL");
      expect(run.userId).toBe(userId);
      expect(run.integrationId).toBe(integrationId);
    });

    it("prevents overlapping manual and scheduled syncs", async () => {
      await acquire("MANUAL");

      await expect(
        acquire("SCHEDULED"),
      ).rejects.toMatchObject({
        code: "SYNC_IN_PROGRESS",
      });
    });

    it("allows only one competing worker to acquire a lease", async () => {
      const results =
        await Promise.allSettled([
          acquire("MANUAL"),
          acquire("SCHEDULED"),
        ]);

      const successful = results.filter(
        (result) =>
          result.status === "fulfilled",
      );

      const rejected = results.filter(
        (result) =>
          result.status === "rejected",
      );

      expect(successful).toHaveLength(1);
      expect(rejected).toHaveLength(1);

      expect(rejected[0]).toMatchObject({
        reason: {
          code: "SYNC_IN_PROGRESS",
        },
      });

      const runningCount =
        await prisma.emailSyncRun.count({
          where: {
            integrationId,
            status: "RUNNING",
          },
        });

      expect(runningCount).toBe(1);
    });

    it("rejects synchronization for another user's integration", async () => {
      await expect(
        repository.acquireGmailSyncLease({
          userId: secondUserId,
          integrationId,
          trigger: "MANUAL",
        }),
      ).rejects.toMatchObject({
        code: "INTEGRATION_NOT_FOUND",
      });
    });

    it("rejects scheduled sync when automatic sync is disabled", async () => {
      await prisma.emailIntegration.update({
        where: {
          id: integrationId,
        },
        data: {
          autoSyncEnabled: false,
        },
      });

      await expect(
        acquire("SCHEDULED"),
      ).rejects.toMatchObject({
        code: "AUTO_SYNC_DISABLED",
      });
    });

    it("allows manual sync when automatic sync is disabled", async () => {
      await prisma.emailIntegration.update({
        where: {
          id: integrationId,
        },
        data: {
          autoSyncEnabled: false,
        },
      });

      const lease = await acquire("MANUAL");

      expect(lease.leaseId).toBeTruthy();
    });

    it("rejects synchronization for disconnected integrations", async () => {
      await prisma.emailIntegration.update({
        where: {
          id: integrationId,
        },
        data: {
          status: "DISCONNECTED",
        },
      });

      await expect(
        acquire(),
      ).rejects.toMatchObject({
        code: "INTEGRATION_INACTIVE",
      });
    });

    it("renews a valid synchronization lease", async () => {
      const lease = await acquire();

      await prisma.emailIntegration.update({
        where: {
          id: integrationId,
        },
        data: {
          syncLeaseExpiresAt: new Date(
            Date.now() + 60000,
          ),
        },
      });

      const before =
        await getIntegration();

      const renewedAt =
        await repository.renewGmailSyncLease(
          lease,
        );

      const after =
        await getIntegration();

      expect(
        renewedAt.getTime(),
      ).toBeGreaterThan(
        before.syncLeaseExpiresAt!.getTime(),
      );

      expect(
        after.syncLeaseExpiresAt?.getTime(),
      ).toBe(renewedAt.getTime());
    });

    it("rejects renewal of an expired lease", async () => {
      const lease = await acquire();

      await expireLease();

      await expect(
        repository.renewGmailSyncLease(
          lease,
        ),
      ).rejects.toMatchObject({
        code: "LEASE_LOST",
      });
    });

    it("recovers expired leases and closes abandoned runs", async () => {
      const oldLease = await acquire();

      await expireLease();

      const newLease = await acquire();

      expect(newLease.leaseId)
        .not.toBe(oldLease.leaseId);

      const oldRun =
        await getRun(oldLease);

      expect(oldRun.status).toBe("FAILED");
      expect(oldRun.errorCode)
        .toBe("LEASE_EXPIRED");

      const integration =
        await getIntegration();

      expect(integration.syncLeaseId)
        .toBe(newLease.leaseId);
    });

    it("advances the cursor only after successful synchronization", async () => {
      const lease = await acquire();

      const summary =
        createEmptySyncSummary(30);

      summary.matchedMessages = 5;
      summary.createdApplications = 3;
      summary.duplicates = 2;

      const result =
        await repository.completeGmailSync({
          lease,
          summary,
          mode: "FULL",
          endHistoryId: "100500",
        });

      const integration =
        await getIntegration();

      const run = await getRun(lease);

      expect(result.status).toBe("COMPLETED");

      expect(integration.historyId)
        .toBe("100500");

      expect(integration.syncLeaseId)
        .toBeNull();

      expect(integration.lastSyncedAt)
        .not.toBeNull();

      expect(integration.nextSyncAt)
        .not.toBeNull();

      expect(run.status).toBe("COMPLETED");
      expect(run.createdApplications).toBe(3);
      expect(run.matchedMessages).toBe(5);
      expect(run.duplicates).toBe(2);
      expect(run.endHistoryId).toBe("100500");
    });

    it("preserves the cursor after partial synchronization", async () => {
      await prisma.emailIntegration.update({
        where: {
          id: integrationId,
        },
        data: {
          historyId: "100000",
        },
      });

      const lease = await acquire();

      expect(lease.mode).toBe("INCREMENTAL");

      const summary =
        createEmptySyncSummary(30);

      summary.hasMore = true;

      const result =
        await repository.completeGmailSync({
          lease,
          summary,
          mode: "INCREMENTAL",
          endHistoryId: "200000",
        });

      const integration =
        await getIntegration();

      expect(result.status).toBe("PARTIAL");
      expect(integration.historyId)
        .toBe("100000");

      expect(integration.lastSyncedAt)
        .toBeNull();

      expect(integration.syncLeaseId)
        .toBeNull();
    });

    it("preserves the cursor and schedules retries after failure", async () => {
      await prisma.emailIntegration.update({
        where: {
          id: integrationId,
        },
        data: {
          historyId: "100000",
        },
      });

      const lease = await acquire();

      await repository.failGmailSync({
        lease,
        errorCode: "GMAIL_REQUEST_FAILED",
        errorMessage: "Synthetic test failure.",
      });

      const integration =
        await getIntegration();

      const run = await getRun(lease);

      expect(integration.historyId)
        .toBe("100000");

      expect(
        integration.consecutiveSyncFailures,
      ).toBe(1);

      expect(integration.syncLeaseId)
        .toBeNull();

      expect(
        integration.nextSyncAt?.getTime(),
      ).toBeGreaterThan(Date.now());

      expect(run.status).toBe("FAILED");

      expect(run.errorCode)
        .toBe("GMAIL_REQUEST_FAILED");
    });

    it("prevents stale workers from finalizing or releasing newer leases", async () => {
      const oldLease = await acquire();

      await expireLease();

      const newLease = await acquire();

      await expect(
        repository.completeGmailSync({
          lease: oldLease,
          summary: createEmptySyncSummary(30),
          mode: "FULL",
          endHistoryId: "999999",
        }),
      ).rejects.toMatchObject({
        code: "LEASE_LOST",
      });

      await repository.failGmailSync({
        lease: oldLease,
        errorCode: "LEASE_LOST",
        errorMessage: "Synthetic stale worker.",
      });

      const integration =
        await getIntegration();

      expect(integration.syncLeaseId)
        .toBe(newLease.leaseId);

      expect(integration.historyId)
        .toBeNull();

      const newRun =
        await getRun(newLease);

      expect(newRun.status).toBe("RUNNING");
    });

    it("prevents stale or missing leases from processing email", async () => {
      const oldLease = await acquire();

      await expireLease();

      const newLease = await acquire();

      const message = createMessage();

      await expect(
        processEmail({
          userId,
          integrationId,
          message,
          lease: oldLease,
        }),
      ).rejects.toMatchObject({
        code: "LEASE_LOST",
      });

      await expect(
        processEmail({
          userId,
          integrationId,
          message,
        }),
      ).rejects.toMatchObject({
        code: "SYNC_IN_PROGRESS",
      });

      const before =
        await prisma.emailMessage.count({
          where: {
            userId,
            integrationId,
            providerMessageId: message.id,
          },
        });

      expect(before).toBe(0);

      await processEmail({
        userId,
        integrationId,
        message,
        lease: newLease,
      });

      const after =
        await prisma.emailMessage.count({
          where: {
            userId,
            integrationId,
            providerMessageId: message.id,
          },
        });

      expect(after).toBe(1);
    });
  },
);