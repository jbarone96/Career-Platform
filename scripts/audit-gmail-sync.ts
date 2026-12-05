
import { loadEnvConfig } from "@next/env";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../src/generated/prisma/client";

loadEnvConfig(process.cwd());

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is missing.");
}

const prisma = new PrismaClient({
  adapter: new PrismaNeon({
    connectionString,
  }),
});

const issues: string[] = [];
const warnings: string[] = [];

function section(title: string) {
  console.log(`\n${title}`);
  console.log("=".repeat(65));
}

function isValidCursor(
  value: string | null,
): value is string {
  return value !== null && /^[1-9]\d*$/.test(value);
}

function formatDate(value: Date | null) {
  return value?.toISOString() ?? "None";
}

function normalize(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function countBy<T>(
  items: T[],
  getKey: (item: T) => string,
) {
  const counts: Record<string, number> = {};

  for (const item of items) {
    const key = getKey(item);
    counts[key] = (counts[key] ?? 0) + 1;
  }

  return counts;
}

async function main() {
  const email = process.argv
    .find((arg) => arg.startsWith("--email="))
    ?.slice("--email=".length)
    .trim();

  if (!email) {
    throw new Error(
      "Provide an account using --email=your@email.com",
    );
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
    },
  });

  if (!user) {
    throw new Error("User account not found.");
  }

  const now = new Date();

  section("MISSION 2030 — GMAIL INTEGRITY AUDIT");

  console.log(`Account: ${user.email}`);
  console.log(`Audit time: ${now.toISOString()}`);
  console.log("Mode: READ ONLY");

  const integrations =
    await prisma.emailIntegration.findMany({
      where: {
        userId: user.id,
        provider: "GMAIL",
      },
      select: {
        id: true,
        email: true,
        status: true,
        historyId: true,
        autoSyncEnabled: true,
        lastSyncedAt: true,
        lastSyncAttemptAt: true,
        nextSyncAt: true,
        consecutiveSyncFailures: true,
        syncLeaseId: true,
        syncLeaseExpiresAt: true,
      },
    });

  if (integrations.length === 0) {
    warnings.push("No Gmail integrations found.");
  }

  for (const integration of integrations) {
    section(`INTEGRATION: ${integration.email}`);

    console.table({
      status: integration.status,
      automaticSync: integration.autoSyncEnabled,
      historyCursor: integration.historyId,
      lastSuccessfulSync: formatDate(
        integration.lastSyncedAt,
      ),
      lastAttempt: formatDate(
        integration.lastSyncAttemptAt,
      ),
      nextEligibleSync: formatDate(
        integration.nextSyncAt,
      ),
      consecutiveFailures:
        integration.consecutiveSyncFailures,
      leasePresent: Boolean(integration.syncLeaseId),
      leaseExpiresAt: formatDate(
        integration.syncLeaseExpiresAt,
      ),
    });

    const hasLiveLease =
      Boolean(integration.syncLeaseId) &&
      integration.syncLeaseExpiresAt !== null &&
      integration.syncLeaseExpiresAt > now;

    if (
      integration.syncLeaseId &&
      !hasLiveLease
    ) {
      warnings.push(
        `Expired or incomplete lease: ${integration.id}`,
      );
    }

    if (
      integration.historyId !== null &&
      !isValidCursor(integration.historyId)
    ) {
      issues.push(
        `Invalid integration cursor: ${integration.id}`,
      );
    }

    if (
      integration.status === "ACTIVE" &&
      integration.lastSyncedAt &&
      !integration.historyId
    ) {
      warnings.push(
        `Previously synchronized integration has no cursor: ${integration.id}`,
      );
    }

    const runs =
      await prisma.emailSyncRun.findMany({
        where: {
          userId: user.id,
          integrationId: integration.id,
        },
        select: {
          id: true,
          trigger: true,
          mode: true,
          status: true,
          leaseId: true,
          startedAt: true,
          completedAt: true,
          durationMs: true,
          startHistoryId: true,
          endHistoryId: true,
          matchedMessages: true,
          createdApplications: true,
          matchedApplications: true,
          needsReview: true,
          ignored: true,
          duplicates: true,
          failed: true,
          hasMore: true,
          errorCode: true,
        },
        orderBy: [
          { startedAt: "asc" },
          { id: "asc" },
        ],
      });

    section("SYNCHRONIZATION RUNS");

    console.log(`Total runs: ${runs.length}`);
    console.log("By status:");
    console.table(countBy(runs, (run) => run.status));

    console.log("By trigger:");
    console.table(countBy(runs, (run) => run.trigger));

    console.log("By mode:");
    console.table(countBy(runs, (run) => run.mode));

    const completed = runs.filter(
      (run) => run.status === "COMPLETED",
    );

    const partial = runs.filter(
      (run) => run.status === "PARTIAL",
    );

    const failed = runs.filter(
      (run) => run.status === "FAILED",
    );

    const healthyPartial = partial.filter(
      (run) => run.failed === 0 && run.hasMore,
    );

    const durations = completed
      .map((run) => run.durationMs)
      .filter(
        (value): value is number =>
          value !== null && value >= 0,
      )
      .sort((a, b) => a - b);

    const averageDuration =
      durations.length > 0
        ? durations.reduce(
            (sum, value) => sum + value,
            0,
          ) / durations.length
        : 0;

    const p95Duration =
      durations.length > 0
        ? durations[
            Math.ceil(durations.length * 0.95) - 1
          ]
        : 0;

    console.table({
      completed: completed.length,
      partial: partial.length,
      healthyPartial: healthyPartial.length,
      failed: failed.length,
      averageCompletedDurationMs:
        Math.round(averageDuration),
      p95CompletedDurationMs: p95Duration,
      longestCompletedDurationMs:
        durations.at(-1) ?? 0,
    });

    const totals = runs.reduce(
      (result, run) => ({
        discovered:
          result.discovered + run.matchedMessages,
        imported:
          result.imported + run.createdApplications,
        matched:
          result.matched + run.matchedApplications,
        needsReview:
          result.needsReview + run.needsReview,
        ignored: result.ignored + run.ignored,
        duplicates:
          result.duplicates + run.duplicates,
        failed: result.failed + run.failed,
      }),
      {
        discovered: 0,
        imported: 0,
        matched: 0,
        needsReview: 0,
        ignored: 0,
        duplicates: 0,
        failed: 0,
      },
    );

    console.log("Cumulative execution counters:");
    console.table(totals);

    let previousCompletedCursor: bigint | null = null;

    for (const run of runs) {
      if (run.status === "RUNNING") {
        if (
          !hasLiveLease ||
          run.leaseId !== integration.syncLeaseId
        ) {
          warnings.push(
            `Potential abandoned run: ${run.id}`,
          );
        }

        continue;
      }

      if (!run.completedAt) {
        issues.push(
          `Terminal run missing completion time: ${run.id}`,
        );
      }

      if (
        run.completedAt &&
        run.completedAt < run.startedAt
      ) {
        issues.push(
          `Invalid run timestamps: ${run.id}`,
        );
      }

      if (run.status !== "COMPLETED") {
        continue;
      }

      if (run.hasMore || run.failed > 0) {
        issues.push(
          `Completed run contains unfinished work: ${run.id}`,
        );
      }

      if (!isValidCursor(run.endHistoryId)) {
        warnings.push(
          `Completed run missing valid end cursor: ${run.id}`,
        );

        continue;
      }

      const endCursor = BigInt(run.endHistoryId);

      if (
        isValidCursor(run.startHistoryId) &&
        endCursor < BigInt(run.startHistoryId)
      ) {
        issues.push(
          `Cursor regression within run: ${run.id}`,
        );
      }

      if (
        previousCompletedCursor !== null &&
        endCursor < previousCompletedCursor
      ) {
        issues.push(
          `Cursor regression across completed runs: ${run.id}`,
        );
      }

      previousCompletedCursor = endCursor;
    }

    if (
      previousCompletedCursor !== null &&
      isValidCursor(integration.historyId) &&
      BigInt(integration.historyId) <
        previousCompletedCursor
    ) {
      issues.push(
        `Integration cursor behind completed run: ${integration.id}`,
      );
    }

    if (failed.length > 0) {
      console.log("Failed run error codes:");

      console.table(
        countBy(
          failed,
          (run) => run.errorCode ?? "UNKNOWN",
        ),
      );
    }

    console.log("Latest 10 synchronization runs:");

    console.table(
      runs.slice(-10).reverse().map((run) => ({
        startedAt: formatDate(run.startedAt),
        trigger: run.trigger,
        mode: run.mode,
        status: run.status,
        durationMs: run.durationMs,
        discovered: run.matchedMessages,
        imported: run.createdApplications,
        matched: run.matchedApplications,
        failed: run.failed,
        errorCode: run.errorCode,
      })),
    );

    section("DURABLE SYNCHRONIZATION BATCHES");

    const batches =
      await prisma.emailSyncBatch.findMany({
        where: {
          userId: user.id,
          integrationId: integration.id,
        },
        select: {
          id: true,
          mode: true,
          status: true,
          activeKey: true,
          startHistoryId: true,
          endHistoryId: true,
          nextPageToken: true,
          discoveryCompletedAt: true,
          completedAt: true,
          discoveryPages: true,
          lastErrorCode: true,
        },
        orderBy: {
          createdAt: "asc",
        },
      });

    console.log(`Total batches: ${batches.length}`);

    console.table(
      countBy(batches, (batch) => batch.status),
    );

    const activeBatches = batches.filter(
      (batch) => batch.activeKey !== null,
    );

    if (activeBatches.length > 1) {
      issues.push(
        `Multiple active batches: ${integration.id}`,
      );
    }

    const messages =
      await prisma.emailMessage.findMany({
        where: {
          userId: user.id,
          integrationId: integration.id,
        },
        select: {
          id: true,
          providerMessageId: true,
          processingStatus: true,
          applicationId: true,
          processedAt: true,
          updatedAt: true,
        },
      });

    const messagesByProviderId = new Map(
      messages.map((message) => [
        message.providerMessageId,
        message,
      ]),
    );

    const terminalStatuses = new Set([
      "PROCESSED",
      "NEEDS_REVIEW",
      "IGNORED",
    ]);

    const queueTotals = {
      PENDING: 0,
      READY: 0,
      PROCESSED: 0,
      IGNORED: 0,
    };

    const batchRows = [];

    for (const batch of batches) {
      const queue =
        await prisma.emailSyncQueueItem.findMany({
          where: {
            userId: user.id,
            batchId: batch.id,
          },
          select: {
            id: true,
            providerMessageId: true,
            status: true,
            receivedAt: true,
            processedAt: true,
            attemptCount: true,
          },
        });

      const counts = {
        PENDING: 0,
        READY: 0,
        PROCESSED: 0,
        IGNORED: 0,
      };

      for (const item of queue) {
        counts[item.status]++;
        queueTotals[item.status]++;

        if (
          item.status === "READY" &&
          !item.receivedAt
        ) {
          issues.push(
            `Ready queue item missing receivedAt: ${item.id}`,
          );
        }

        if (item.status === "PROCESSED") {
          const message = messagesByProviderId.get(
            item.providerMessageId,
          );

          if (
            !message ||
            !terminalStatuses.has(
              message.processingStatus,
            )
          ) {
            issues.push(
              `Processed queue item lacks terminal email: ${item.id}`,
            );
          }
        }

        if (
          (item.status === "PROCESSED" ||
            item.status === "IGNORED") &&
          !item.processedAt
        ) {
          warnings.push(
            `Terminal queue item missing timestamp: ${item.id}`,
          );
        }
      }

      const remaining =
        counts.PENDING + counts.READY;

      if (
        batch.status === "COMPLETED" &&
        remaining > 0
      ) {
        issues.push(
          `Completed batch has ${remaining} unfinished items: ${batch.id}`,
        );
      }

      if (batch.status === "COMPLETED") {
        if (
          batch.activeKey !== null ||
          batch.nextPageToken !== null ||
          !batch.discoveryCompletedAt ||
          !batch.completedAt ||
          !isValidCursor(batch.endHistoryId)
        ) {
          issues.push(
            `Invalid completed batch state: ${batch.id}`,
          );
        }
      }

      if (
        (batch.status === "DISCOVERING" ||
          batch.status === "PROCESSING") &&
        batch.activeKey !== "ACTIVE"
      ) {
        issues.push(
          `Unfinished batch missing active key: ${batch.id}`,
        );
      }

      batchRows.push({
        id: batch.id,
        mode: batch.mode,
        status: batch.status,
        total: queue.length,
        pending: counts.PENDING,
        ready: counts.READY,
        processed: counts.PROCESSED,
        ignored: counts.IGNORED,
        discoveryPages: batch.discoveryPages,
      });
    }

    console.log("Latest 10 batches:");
    console.table(batchRows.slice(-10));

    section("QUEUE TOTALS");

    console.table(queueTotals);

    section("PERSISTED EMAIL MESSAGES");

    console.log(`Total messages: ${messages.length}`);

    console.table(
      countBy(
        messages,
        (message) => message.processingStatus,
      ),
    );

    const duplicateMessages = countBy(
      messages,
      (message) => message.providerMessageId,
    );

    for (const [providerId, count] of Object.entries(
      duplicateMessages,
    )) {
      if (count > 1) {
        issues.push(
          `Duplicate persisted provider message: ${providerId}`,
        );
      }
    }

    const staleThreshold =
      now.getTime() - 10 * 60 * 1000;

    for (const message of messages) {
      if (
        message.processingStatus === "PROCESSING" &&
        message.updatedAt.getTime() < staleThreshold
      ) {
        warnings.push(
          `Potential stale processing message: ${message.id}`,
        );
      }
    }
  }

  section("APPLICATION INTEGRITY");

  const applications =
    await prisma.application.findMany({
      where: {
        userId: user.id,
      },
      select: {
        id: true,
        title: true,
        normalizedTitle: true,
        status: true,
        archivedAt: true,
        appliedAt: true,
        requisitionId: true,
        company: {
          select: {
            name: true,
          },
        },
        statusHistory: {
          select: {
            newStatus: true,
            changedAt: true,
          },
          orderBy: [
            { changedAt: "desc" },
            { id: "desc" },
          ],
          take: 1,
        },
      },
    });

  const activeApplications = applications.filter(
    (application) => !application.archivedAt,
  );

  console.table({
    total: applications.length,
    active: activeApplications.length,
    archived:
      applications.length - activeApplications.length,
  });

  console.table(
    countBy(
      activeApplications,
      (application) => application.status,
    ),
  );

  const applicationGroups = new Map<
    string,
    typeof applications
  >();

  for (const application of applications) {
    const key = [
      normalize(application.company.name),
      normalize(application.title),
    ].join("::");

    const group = applicationGroups.get(key) ?? [];

    group.push(application);
    applicationGroups.set(key, group);

    const latestHistory =
      application.statusHistory[0];

    if (!latestHistory) {
      warnings.push(
        `Application missing status history: ${application.id}`,
      );
    } else if (
      latestHistory.newStatus !== application.status
    ) {
      warnings.push(
        `Application status differs from latest history: ${application.id}`,
      );
    }
  }

  const duplicateCandidates = [
    ...applicationGroups.values(),
  ].filter((group) => group.length > 1);

  console.log(
    `Potential duplicate application groups: ${duplicateCandidates.length}`,
  );

  for (const group of duplicateCandidates) {
    console.table(
      group.map((application) => ({
        id: application.id,
        company: application.company.name,
        title: application.title,
        status: application.status,
        requisitionId: application.requisitionId,
        appliedAt: formatDate(application.appliedAt),
        archived: Boolean(application.archivedAt),
      })),
    );
  }

  if (duplicateCandidates.length > 0) {
    warnings.push(
      `${duplicateCandidates.length} potential duplicate application groups require review.`,
    );
  }

  section("FINAL AUDIT RESULTS");

  console.log(`Integrity issues: ${issues.length}`);
  console.log(`Warnings: ${warnings.length}`);

  for (const issue of issues) {
    console.log(`[ISSUE] ${issue}`);
  }

  for (const warning of warnings) {
    console.log(`[WARNING] ${warning}`);
  }

  if (issues.length > 0) {
    console.log("\nRESULT: INVESTIGATION REQUIRED");
    process.exitCode = 2;
  } else if (warnings.length > 0) {
    console.log("\nRESULT: PASS WITH WARNINGS");
  } else {
    console.log("\nRESULT: PASS");
  }

  console.log("No database records were modified.");
}

main()
  .catch((error: unknown) => {
    console.error(
      "Audit execution failed:",
      error instanceof Error
        ? error.name
        : "UnknownError",
    );

    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
