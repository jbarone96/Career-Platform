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

import type { gmail_v1 } from "googleapis";

const mocks = vi.hoisted(() => ({
  database: null as unknown,

  authorize: vi.fn(),

  historyList: vi.fn(),
  messagesList: vi.fn(),
  messagesGet: vi.fn(),
  getProfile: vi.fn(),

  canStartRequest: vi.fn(),
  canContinue: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("@/server/db/client", () => ({
  prisma: mocks.database,
}));

vi.mock(
  "@/server/integrations/gmail/gmail.auth",
  () => ({
    getAuthorizedGmailClient: mocks.authorize,
  }),
);

vi.mock(
  "@/server/integrations/gmail/gmail.execution",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import(
          "@/server/integrations/gmail/gmail.execution"
        )
      >();

    return {
      ...actual,

      createGmailExecutionBudget: () => ({
        remainingMs: () => 120000,

        canStartRequest:
          mocks.canStartRequest,

        canContinue:
          mocks.canContinue,

        requestTimeoutMs: () => 15000,
      }),
    };
  },
);

const enabled =
  process.env.RUN_DB_INTEGRATION_TESTS === "true";

let prisma: PrismaClient;

let runGmailSync: typeof import(
  "@/server/integrations/gmail/gmail.sync.engine"
).runGmailSync;

let sync: typeof import(
  "@/server/integrations/gmail/gmail.sync.repository"
);

let queue: typeof import(
  "@/server/integrations/gmail/gmail.queue.repository"
);

let userId: string;
let secondUserId: string;
let integrationId: string;

const createdUserIds: string[] = [];

const gmail = {
  users: {
    history: {
      list: mocks.historyList,
    },

    messages: {
      list: mocks.messagesList,
      get: mocks.messagesGet,
    },

    getProfile: mocks.getProfile,
  },
};

function normalizeDatabaseUrl(value: string) {
  const url = new URL(value);

  return (
    url.hostname.replace("-pooler.", ".") +
    url.pathname
  );
}

function googleError(status: number) {
  return Object.assign(
    new Error(`Synthetic Gmail error ${status}`),
    {
      code: status,

      response: {
        status,
      },
    },
  );
}

function historyPage(
  messageIds: string[],
  options: {
    nextPageToken?: string;
    historyId?: string;
  } = {},
) {
  return {
    data: {
      history: [
        {
          id: "100100",

          messagesAdded: messageIds.map(
            (id) => ({
              message: { id },
            }),
          ),
        },
      ],

      historyId:
        options.historyId ?? "100500",

      ...(options.nextPageToken
        ? {
            nextPageToken:
              options.nextPageToken,
          }
        : {}),
    },
  };
}

function fullDiscoveryPage(
  messageIds: string[],
  nextPageToken?: string,
) {
  return {
    data: {
      messages: messageIds.map(
        (id) => ({ id }),
      ),

      ...(nextPageToken
        ? { nextPageToken }
        : {}),
    },
  };
}

interface MessageFixtureOptions {
  receivedAt?: Date;
  subject?: string;
  sender?: string;
  body?: string;
  labels?: string[];
}

function messageFixture(
  id: string,
  options: MessageFixtureOptions = {},
): gmail_v1.Schema$Message {
  const receivedAt =
    options.receivedAt ??
    new Date(Date.now() - 3600000);

  const subject =
    options.subject ??
    "Thank you for your application";

  const sender =
    options.sender ??
    "Recruiting <recruiting@example.invalid>";

  const body =
    options.body ??
    [
      "Thank you for applying.",
      "We have received your application.",
      "Our recruiting team will review it.",
    ].join("\n");

  return {
    id,

    threadId: `thread-${id}`,

    internalDate: String(
      receivedAt.getTime(),
    ),

    labelIds:
      options.labels ?? ["INBOX"],

    snippet: body,

    payload: {
      mimeType: "text/plain",

      headers: [
        {
          name: "Subject",
          value: subject,
        },
        {
          name: "From",
          value: sender,
        },
      ],

      body: {
        data: Buffer.from(
          body,
          "utf8",
        ).toString("base64url"),
      },
    },
  };
}

function installMessages(
  messages: gmail_v1.Schema$Message[],
) {
  const byId = new Map(
    messages.map(
      (message) => [
        message.id,
        message,
      ],
    ),
  );

  mocks.messagesGet.mockImplementation(
    async (request: {
      id: string;
      format: string;
    }) => {
      const message =
        byId.get(request.id);

      if (!message) {
        throw googleError(404);
      }

      return {
        data: message,
      };
    },
  );
}

function requestedMessageIds(
  format: "metadata" | "full",
) {
  return mocks.messagesGet.mock.calls
    .map(([request]) => request)
    .filter(
      (request) =>
        request.format === format,
    )
    .map(
      (request) =>
        request.id as string,
    );
}

async function getIntegration(
  id = integrationId,
) {
  return prisma.emailIntegration.findUniqueOrThrow({
    where: { id },
  });
}

async function getActiveBatch() {
  return prisma.emailSyncBatch.findFirst({
    where: {
      userId,
      integrationId,
      activeKey: "ACTIVE",
    },
  });
}

async function getLatestBatch() {
  return prisma.emailSyncBatch.findFirstOrThrow({
    where: {
      userId,
      integrationId,
    },

    orderBy: [
      { createdAt: "desc" },
      { id: "desc" },
    ],
  });
}

async function getQueueItems(
  batchId: string,
) {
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

async function getLatestRun() {
  return prisma.emailSyncRun.findFirstOrThrow({
    where: {
      userId,
      integrationId,
    },

    orderBy: [
      { startedAt: "desc" },
      { id: "desc" },
    ],
  });
}

async function run() {
  return runGmailSync(
    userId,
    integrationId,
    {
      trigger: "MANUAL",
    },
  );
}

async function createIntegration(
  ownerId: string,
  historyId: string | null = "100000",
) {
  const email =
    `engine-${randomUUID()}@example.invalid`;

  return prisma.emailIntegration.create({
    data: {
      userId: ownerId,
      provider: "GMAIL",
      providerAccountId: email,
      email,

      status: "ACTIVE",

      autoSyncEnabled: true,

      historyId,

      encryptedAccessToken:
        "synthetic-access-token",

      encryptedRefreshToken:
        "synthetic-refresh-token",

      scopes: [
        "https://www.googleapis.com/auth/gmail.readonly",
      ],
    },
  });
}

describe.skipIf(!enabled)(
  "Gmail durable synchronization engine",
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

      const engine = await import(
        "@/server/integrations/gmail/gmail.sync.engine"
      );

      runGmailSync =
        engine.runGmailSync;

      sync = await import(
        "@/server/integrations/gmail/gmail.sync.repository"
      );

      queue = await import(
        "@/server/integrations/gmail/gmail.queue.repository"
      );

      const user =
        await prisma.user.create({
          data: {
            name: "Gmail Engine Test User",

            email:
              `engine-user-${randomUUID()}@example.invalid`,
          },
        });

      userId = user.id;
      createdUserIds.push(user.id);

      const secondUser =
        await prisma.user.create({
          data: {
            name: "Gmail Engine Isolation User",

            email:
              `engine-isolation-${randomUUID()}@example.invalid`,
          },
        });

      secondUserId = secondUser.id;
      createdUserIds.push(secondUser.id);
    }, 30000);

    beforeEach(async () => {
      vi.resetAllMocks();

      mocks.canStartRequest.mockReturnValue(
        true,
      );

      mocks.canContinue.mockReturnValue(
        true,
      );

      mocks.historyList.mockResolvedValue(
        historyPage([]),
      );

      mocks.messagesList.mockResolvedValue(
        fullDiscoveryPage([]),
      );

      mocks.getProfile.mockResolvedValue({
        data: {
          historyId: "200000",
        },
      });

      mocks.messagesGet.mockRejectedValue(
        googleError(404),
      );

      const integration =
        await createIntegration(userId);

      integrationId = integration.id;

      mocks.authorize.mockImplementation(
        async (
          ownerId: string,
          id: string,
        ) => {
          const integration =
            await prisma.emailIntegration.findFirstOrThrow({
              where: {
                id,
                userId: ownerId,
                provider: "GMAIL",
                status: "ACTIVE",
              },
            });

          return {
            gmail,
            integration,
          };
        },
      );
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

    it("completes an incremental synchronization and atomically advances the history cursor", async () => {
      mocks.historyList.mockResolvedValue(
        historyPage(["message-1"]),
      );

      installMessages([
        messageFixture("message-1"),
      ]);

      const result = await run();

      expect(result.status).toBe(
        "COMPLETED",
      );

      expect(result.mode).toBe(
        "INCREMENTAL",
      );

      expect(result.hasMore).toBe(false);
      expect(result.failed).toBe(0);

      const integration =
        await getIntegration();

      expect(integration.historyId).toBe(
        "100500",
      );

      expect(
        integration.syncLeaseId,
      ).toBeNull();

      expect(
        await getActiveBatch(),
      ).toBeNull();

      const batch =
        await getLatestBatch();

      expect(batch.status).toBe(
        "COMPLETED",
      );

      expect(batch.activeKey).toBeNull();

      const items =
        await getQueueItems(batch.id);

      expect(items).toHaveLength(1);

      expect(items[0].status).toBe(
        "PROCESSED",
      );

      const email =
        await prisma.emailMessage.findFirst({
          where: {
            userId,
            integrationId,

            providerMessageId:
              "message-1",
          },
        });

      expect(email).not.toBeNull();
    });

    it("recovers from an expired history cursor using a full discovery window", async () => {
      mocks.historyList.mockRejectedValueOnce(
        googleError(404),
      );

      mocks.messagesList.mockResolvedValue(
        fullDiscoveryPage([
          "recovery-message",
        ]),
      );

      installMessages([
        messageFixture(
          "recovery-message",
        ),
      ]);

      const result = await run();

      expect(result.status).toBe(
        "COMPLETED",
      );

      expect(result.mode).toBe(
        "RECOVERY",
      );

      expect(
        mocks.getProfile,
      ).toHaveBeenCalledTimes(1);

      expect(
        mocks.messagesList,
      ).toHaveBeenCalledTimes(1);

      const batch =
        await getLatestBatch();

      expect(batch.mode).toBe(
        "RECOVERY",
      );

      expect(batch.status).toBe(
        "COMPLETED",
      );

      expect(
        batch.windowStartAt,
      ).not.toBeNull();

      expect(
        batch.windowEndAt,
      ).not.toBeNull();

      expect(
        (await getIntegration()).historyId,
      ).toBe("200000");
    });

    it("restarts invalid pagination while preserving previously discovered message identifiers", async () => {
      mocks.historyList
        .mockResolvedValueOnce(
          historyPage(
            ["first-message"],
            {
              nextPageToken:
                "invalid-token",
            },
          ),
        )
        .mockRejectedValueOnce(
          googleError(400),
        )
        .mockResolvedValueOnce(
          historyPage([
            "first-message",
            "second-message",
          ]),
        );

      installMessages([
        messageFixture("first-message"),
        messageFixture("second-message"),
      ]);

      const result = await run();

      expect(result.status).toBe(
        "COMPLETED",
      );

      expect(
        mocks.historyList,
      ).toHaveBeenCalledTimes(3);

      const calls =
        mocks.historyList.mock.calls;

      expect(
        calls[1][0].pageToken,
      ).toBe("invalid-token");

      expect(
        calls[2][0].pageToken,
      ).toBeUndefined();

      const batch =
        await getLatestBatch();

      const items =
        await getQueueItems(batch.id);

      expect(items).toHaveLength(2);

      expect(
        items.map(
          (item) =>
            item.providerMessageId,
        ),
      ).toEqual([
        "first-message",
        "second-message",
      ]);

      expect(
        items.every(
          (item) =>
            item.status === "PROCESSED",
        ),
      ).toBe(true);
    });

    it("returns partial progress without advancing the cursor when the execution budget is exhausted", async () => {
      mocks.historyList.mockImplementationOnce(
        async () => {
          mocks.canStartRequest.mockReturnValue(
            false,
          );

          return historyPage(
            ["first-message"],
            {
              nextPageToken:
                "resume-token",
            },
          );
        },
      );

      const result = await run();

      expect(result.status).toBe(
        "PARTIAL",
      );

      expect(result.hasMore).toBe(true);

      expect(
        mocks.messagesGet,
      ).not.toHaveBeenCalled();

      const integration =
        await getIntegration();

      expect(integration.historyId).toBe(
        "100000",
      );

      expect(
        integration.syncLeaseId,
      ).toBeNull();

      const batch =
        await getActiveBatch();

      expect(batch?.status).toBe(
        "DISCOVERING",
      );

      expect(batch?.nextPageToken).toBe(
        "resume-token",
      );
    });

    it("resumes interrupted discovery from its persisted pagination checkpoint", async () => {
      mocks.historyList.mockImplementationOnce(
        async () => {
          mocks.canStartRequest.mockReturnValue(
            false,
          );

          return historyPage(
            ["first-message"],
            {
              nextPageToken:
                "resume-token",
            },
          );
        },
      );

      const first = await run();

      expect(first.status).toBe(
        "PARTIAL",
      );

      const originalBatch =
        await getActiveBatch();

      expect(originalBatch).not.toBeNull();

      mocks.canStartRequest.mockReturnValue(
        true,
      );

      mocks.historyList.mockResolvedValueOnce(
        historyPage([
          "second-message",
        ]),
      );

      installMessages([
        messageFixture("first-message"),
        messageFixture("second-message"),
      ]);

      const second = await run();

      expect(second.status).toBe(
        "COMPLETED",
      );

      expect(
        mocks.historyList.mock.calls[1][0]
          .pageToken,
      ).toBe("resume-token");

      const completedBatch =
        await getLatestBatch();

      expect(completedBatch.id).toBe(
        originalBatch?.id,
      );

      expect(
        await getQueueItems(
          completedBatch.id,
        ),
      ).toHaveLength(2);

      expect(
        (await getIntegration()).historyId,
      ).toBe("100500");
    });

    it("preserves pending metadata after a temporary retrieval failure and retries successfully", async () => {
      mocks.historyList.mockResolvedValue(
        historyPage([
          "metadata-failure",
        ]),
      );

      installMessages([
        messageFixture(
          "metadata-failure",
        ),
      ]);

      mocks.messagesGet.mockRejectedValueOnce(
        googleError(503),
      );

      const first = await run();

      expect(first.hasMore).toBe(true);
      expect(first.failed).toBe(1);

      const batch =
        await getActiveBatch();

      expect(batch).not.toBeNull();

      const items =
        await getQueueItems(batch!.id);

      expect(items[0].status).toBe(
        "PENDING",
      );

      expect(
        items[0].lastErrorCode,
      ).not.toBeNull();

      expect(
        requestedMessageIds("full"),
      ).toHaveLength(0);

      expect(
        (await getIntegration()).historyId,
      ).toBe("100000");

      const second = await run();

      expect(second.status).toBe(
        "COMPLETED",
      );

      expect(second.failed).toBe(0);

      expect(
        mocks.historyList,
      ).toHaveBeenCalledTimes(1);

      expect(
        (await getIntegration()).historyId,
      ).toBe("100500");
    });

    it("preserves ready messages after full retrieval fails and retries without repeating metadata discovery", async () => {
      const fixture =
        messageFixture(
          "full-retrieval-failure",
        );

      mocks.historyList.mockResolvedValue(
        historyPage([
          "full-retrieval-failure",
        ]),
      );

      mocks.messagesGet.mockImplementation(
        async (request: {
          format: string;
        }) => {
          if (
            request.format === "full"
          ) {
            throw googleError(503);
          }

          return {
            data: fixture,
          };
        },
      );

      const first = await run();

      expect(first.hasMore).toBe(true);
      expect(first.failed).toBe(1);

      const batch =
        await getActiveBatch();

      expect(batch).not.toBeNull();

      const items =
        await getQueueItems(batch!.id);

      expect(items[0].status).toBe(
        "READY",
      );

      expect(
        items[0].receivedAt,
      ).not.toBeNull();

      expect(
        (await getIntegration()).historyId,
      ).toBe("100000");

      installMessages([fixture]);

      const second = await run();

      expect(second.status).toBe(
        "COMPLETED",
      );

      expect(
        requestedMessageIds("metadata"),
      ).toEqual([
        "full-retrieval-failure",
      ]);

      expect(
        requestedMessageIds("full"),
      ).toEqual([
        "full-retrieval-failure",
        "full-retrieval-failure",
      ]);

      expect(
        (await getIntegration()).historyId,
      ).toBe("100500");
    });

    it("preserves synchronization progress and applies backoff when Gmail rate limits requests", async () => {
      mocks.historyList
        .mockResolvedValueOnce(
          historyPage(
            ["first-message"],
            {
              nextPageToken:
                "rate-limit-token",
            },
          ),
        )
        .mockRejectedValueOnce(
          googleError(429),
        );

      const startedAt = Date.now();

      await expect(
        run(),
      ).rejects.toMatchObject({
        code: "GMAIL_RATE_LIMITED",
      });

      const integration =
        await getIntegration();

      expect(integration.historyId).toBe(
        "100000",
      );

      expect(
        integration.consecutiveSyncFailures,
      ).toBeGreaterThan(0);

      expect(
        integration.nextSyncAt?.getTime(),
      ).toBeGreaterThan(startedAt);

      expect(
        integration.syncLeaseId,
      ).toBeNull();

      const batch =
        await getActiveBatch();

      expect(batch?.nextPageToken).toBe(
        "rate-limit-token",
      );

      expect(
        await getQueueItems(batch!.id),
      ).toHaveLength(1);

      const runRecord =
        await getLatestRun();

      expect(runRecord.status).toBe(
        "FAILED",
      );

      expect(runRecord.errorCode).toBe(
        "GMAIL_RATE_LIMITED",
      );
    });

    it("deduplicates message identifiers across discovery pages and subsequent synchronization runs", async () => {
      mocks.historyList
        .mockResolvedValueOnce(
          historyPage(
            [
              "duplicate-message",
              "duplicate-message",
            ],
            {
              nextPageToken:
                "second-page",
            },
          ),
        )
        .mockResolvedValueOnce(
          historyPage([
            "duplicate-message",
          ]),
        );

      installMessages([
        messageFixture(
          "duplicate-message",
        ),
      ]);

      const first = await run();

      expect(first.status).toBe(
        "COMPLETED",
      );

      expect(
        requestedMessageIds("full"),
      ).toEqual([
        "duplicate-message",
      ]);

      mocks.historyList.mockResolvedValue(
        historyPage(
          ["duplicate-message"],
          {
            historyId: "101000",
          },
        ),
      );

      const second = await run();

      expect(second.status).toBe(
        "COMPLETED",
      );

      expect(second.duplicates).toBe(1);

      expect(
        requestedMessageIds("full"),
      ).toEqual([
        "duplicate-message",
      ]);

      const count =
        await prisma.emailMessage.count({
          where: {
            userId,
            integrationId,

            providerMessageId:
              "duplicate-message",
          },
        });

      expect(count).toBe(1);

      expect(
        (await getIntegration()).historyId,
      ).toBe("101000");
    });

    it("processes messages chronologically regardless of their discovery order", async () => {
      const now = Date.now();

      mocks.historyList.mockResolvedValue(
        historyPage([
          "newest-message",
          "oldest-message",
          "middle-message",
        ]),
      );

      installMessages([
        messageFixture(
          "newest-message",
          {
            receivedAt: new Date(
              now - 1000,
            ),
          },
        ),

        messageFixture(
          "oldest-message",
          {
            receivedAt: new Date(
              now - 3000,
            ),
          },
        ),

        messageFixture(
          "middle-message",
          {
            receivedAt: new Date(
              now - 2000,
            ),
          },
        ),
      ]);

      const result = await run();

      expect(result.status).toBe(
        "COMPLETED",
      );

      expect(
        requestedMessageIds("full"),
      ).toEqual([
        "oldest-message",
        "middle-message",
        "newest-message",
      ]);
    });

    it("does not process newer messages ahead of a failed older message", async () => {
      const now = Date.now();

      const older = messageFixture(
        "older-message",
        {
          receivedAt: new Date(
            now - 2000,
          ),
        },
      );

      const newer = messageFixture(
        "newer-message",
        {
          receivedAt: new Date(
            now - 1000,
          ),
        },
      );

      mocks.historyList.mockResolvedValue(
        historyPage([
          "newer-message",
          "older-message",
        ]),
      );

      mocks.messagesGet.mockImplementation(
        async (request: {
          id: string;
          format: string;
        }) => {
          if (
            request.id ===
              "older-message" &&
            request.format === "full"
          ) {
            throw googleError(503);
          }

          return {
            data:
              request.id ===
              "older-message"
                ? older
                : newer,
          };
        },
      );

      const first = await run();

      expect(first.hasMore).toBe(true);
      expect(first.failed).toBe(1);

      expect(
        requestedMessageIds("full"),
      ).toEqual([
        "older-message",
      ]);

      expect(
        (await getIntegration()).historyId,
      ).toBe("100000");

      installMessages([
        older,
        newer,
      ]);

      const second = await run();

      expect(second.status).toBe(
        "COMPLETED",
      );

      expect(
        requestedMessageIds("full"),
      ).toEqual([
        "older-message",
        "older-message",
        "newer-message",
      ]);
    });

    it("rejects cross-account queue access without altering the original synchronization state", async () => {
      mocks.historyList.mockImplementationOnce(
        async () => {
          mocks.canStartRequest.mockReturnValue(
            false,
          );

          return historyPage(
            ["protected-message"],
            {
              nextPageToken:
                "protected-token",
            },
          );
        },
      );

      const first = await run();

      expect(first.status).toBe(
        "PARTIAL",
      );

      const protectedBatch =
        await getActiveBatch();

      expect(
        protectedBatch,
      ).not.toBeNull();

      const otherIntegration =
        await createIntegration(
          secondUserId,
        );

      const otherLease =
        await sync.acquireGmailSyncLease({
          userId: secondUserId,

          integrationId:
            otherIntegration.id,

          trigger: "MANUAL",
        });

      await expect(
        queue.saveSyncDiscoveryPage({
          lease: otherLease,

          batchId:
            protectedBatch!.id,

          expectedPageToken:
            "protected-token",

          messageIds: [
            "unauthorized-message",
          ],

          nextPageToken: null,

          endHistoryId: "100500",
        }),
      ).rejects.toThrow();

      const original =
        await getActiveBatch();

      expect(original?.id).toBe(
        protectedBatch?.id,
      );

      expect(original?.nextPageToken).toBe(
        "protected-token",
      );

      const items =
        await getQueueItems(
          protectedBatch!.id,
        );

      expect(items).toHaveLength(1);

      expect(
        items[0].providerMessageId,
      ).toBe("protected-message");

      expect(
        (await getIntegration()).historyId,
      ).toBe("100000");

      expect(
        (
          await getIntegration(
            otherIntegration.id,
          )
        ).historyId,
      ).toBe("100000");
    });
  },
);