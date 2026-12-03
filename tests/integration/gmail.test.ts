import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";

import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { loadEnvConfig } from "@next/env";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "@/generated/prisma/client";

import type { ParsedGmailMessage } from
  "@/server/integrations/gmail/gmail.types";

import type { ApplicationStatus } from
  "@/generated/prisma/client";

vi.mock("server-only", () => ({}));

const database = vi.hoisted(() => ({
  client: null as unknown,
}));

vi.mock("@/server/db/client", () => ({
  prisma: database.client,
}));

const enabled =
  process.env.RUN_DB_INTEGRATION_TESTS === "true";

const runId = randomUUID();

let prisma: PrismaClient;

let processEmail: typeof import(
  "@/server/email/processing/email.processor"
).processEmail;

let userId: string;
let secondUserId: string;
let integrationId: string;

const createdUserIds: string[] = [];

const APPLIED_AT =
  new Date("2026-11-20T12:00:00Z");

const RESPONSE_AT =
  new Date("2026-11-21T12:00:00Z");

const INTERVIEW_AT =
  new Date("2026-11-22T12:00:00Z");

const ASSESSMENT_AT =
  new Date("2026-11-23T12:00:00Z");

const OFFER_AT =
  new Date("2026-11-24T12:00:00Z");

const OLD_EMAIL_AT =
  new Date("2026-11-19T12:00:00Z");

const ROLE = "Senior Software Engineer";

function createMessage(
  company: string,
  body: string,
  receivedAt: Date = RESPONSE_AT,
  subject?: string,
): ParsedGmailMessage {
  return {
    id: randomUUID(),
    threadId: randomUUID(),

    subject:
      subject ??
      `Application for ${ROLE} at ${company}`,

    senderName: `${company} Recruiting`,
    senderEmail: "recruiting@example.invalid",

    body: [
      `Company: ${company}`,
      `Position: ${ROLE}`,
      "",
      body,
    ].join("\n"),

    snippet: body.slice(0, 200),

    receivedAt,
  };
}

function createRawMessage(
  body: string,
  options: {
    subject?: string;
    senderName?: string | null;
    snippet?: string;
    receivedAt?: Date;
  } = {},
): ParsedGmailMessage {
  return {
    id: randomUUID(),
    threadId: randomUUID(),

    subject:
      options.subject ?? "Application update",

    senderName:
      options.senderName ?? null,

    senderEmail:
      "recruiting@example.invalid",

    body,

    snippet:
      options.snippet ?? body.slice(0, 200),

    receivedAt:
      options.receivedAt ?? RESPONSE_AT,
  };
}

async function send(
  message: ParsedGmailMessage,
) {
  return processEmail({
    userId,
    integrationId,
    message,
  });
}

async function createApplication(
  companyName: string,
  options: {
    status?: ApplicationStatus;
    archived?: boolean;
    ownerId?: string;
  } = {},
) {
  const ownerId =
    options.ownerId ?? userId;

  const status =
    options.status ?? "APPLIED";

  const company =
    await prisma.company.upsert({
      where: {
        userId_normalizedName: {
          userId: ownerId,
          normalizedName:
            companyName.toLowerCase(),
        },
      },

      update: {},

      create: {
        userId: ownerId,
        name: companyName,
        normalizedName:
          companyName.toLowerCase(),
      },
    });

  return prisma.application.create({
    data: {
      userId: ownerId,
      companyId: company.id,

      title: ROLE,
      normalizedTitle: ROLE.toLowerCase(),

      status,
      source: "OTHER",

      appliedAt: APPLIED_AT,
      lastActivityAt: APPLIED_AT,

      archivedAt:
        options.archived ? new Date() : null,

      statusHistory: {
        create: {
          newStatus: status,
          source: "MANUAL",
          changedAt: APPLIED_AT,
          reason: "Integration test fixture",
        },
      },
    },
  });
}

async function getApplication(
  applicationId: string,
  ownerId = userId,
) {
  return prisma.application.findUniqueOrThrow({
    where: {
      userId_id: {
        userId: ownerId,
        id: applicationId,
      },
    },

    include: {
      statusHistory: {
        orderBy: {
          changedAt: "asc",
        },
      },
    },
  });
}

async function getReview(
  message: ParsedGmailMessage,
) {
  return prisma.emailReviewItem.findFirst({
    where: {
      userId,

      emailMessage: {
        providerMessageId: message.id,
      },
    },
  });
}

async function getEmail(
  message: ParsedGmailMessage,
) {
  return prisma.emailMessage.findUniqueOrThrow({
    where: {
      integrationId_providerMessageId: {
        integrationId,
        providerMessageId: message.id,
      },
    },
  });
}

async function getClassification(
  message: ParsedGmailMessage,
) {
  const email = await getEmail(message);

  return prisma.emailClassification.findFirstOrThrow({
    where: {
      userId,
      emailMessageId: email.id,
    },
  });
}

function normalizeDatabaseHost(
  hostname: string,
): string {
  return hostname
    .toLowerCase()
    .replace("-pooler.", ".");
}

function isSameDatabase(
  first: string,
  second: string,
): boolean {
  const firstUrl = new URL(first);
  const secondUrl = new URL(second);

  return (
    normalizeDatabaseHost(
      firstUrl.hostname,
    ) ===
      normalizeDatabaseHost(
        secondUrl.hostname,
      ) &&
    firstUrl.pathname === secondUrl.pathname
  );
}

describe.skipIf(!enabled)(
  "Gmail database integration",
  () => {
    beforeAll(async () => {
      loadEnvConfig(process.cwd(), true);

      const connectionString =
        process.env.TEST_DATABASE_URL;

      if (!connectionString) {
        throw new Error(
          "TEST_DATABASE_URL is required. Use an isolated test database.",
        );
      }

      // Next.js excludes .env.local in test mode.
      // Explicitly load it so we can compare the
      // test database against the application DB.

      if (existsSync(".env.local")) {
        process.loadEnvFile(".env.local");
      }

      const applicationDatabaseUrls = [
        process.env.DATABASE_URL,
        process.env.DIRECT_URL,
      ].filter(
        (value): value is string =>
          Boolean(value),
      );

      if (!applicationDatabaseUrls.length) {
        throw new Error(
          "Unable to verify application database isolation. DATABASE_URL or DIRECT_URL is required.",
        );
      }

      for (const value of applicationDatabaseUrls) {
        if (
          isSameDatabase(
            connectionString,
            value,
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

      database.client = prisma;

      const processor = await import(
        "@/server/email/processing/email.processor"
      );

      processEmail = processor.processEmail;

      const user = await prisma.user.create({
        data: {
          name: "Gmail Integration Test",
          email:
            `gmail-test-${runId}@example.invalid`,
        },
      });

      userId = user.id;
      createdUserIds.push(user.id);

      const secondUser =
        await prisma.user.create({
          data: {
            name: "Isolation Test User",
            email:
              `isolation-test-${runId}@example.invalid`,
          },
        });

      secondUserId = secondUser.id;
      createdUserIds.push(secondUser.id);

      const integration =
        await prisma.emailIntegration.create({
          data: {
            userId,

            provider: "GMAIL",
            status: "ACTIVE",

            email:
              `gmail-test-${runId}@example.invalid`,

            providerAccountId:
              `integration-test-${runId}`,

            scopes: [
              "https://www.googleapis.com/auth/gmail.readonly",
            ],
          },
        });

      integrationId = integration.id;
    }, 60000);

    afterAll(async () => {
      if (!prisma) return;

      try {
        if (!createdUserIds.length) return;

        const users =
          await prisma.user.findMany({
            where: {
              id: {
                in: createdUserIds,
              },
            },

            select: {
              id: true,
              email: true,
            },
          });

        for (const user of users) {
          if (
            !user.email?.endsWith(
              `-${runId}@example.invalid`,
            )
          ) {
            throw new Error(
              "Refusing to delete non-test user.",
            );
          }
        }

        const where = {
          userId: {
            in: createdUserIds,
          },
        };

        await prisma.$transaction(
          async (tx) => {
            await tx.emailReviewItem.deleteMany({
              where,
            });

            await tx.emailClassification.deleteMany({
              where,
            });

            await tx.emailMessage.deleteMany({
              where,
            });

            await tx.emailIntegration.deleteMany({
              where,
            });

            await tx.contact.deleteMany({
              where,
            });

            await tx.application.deleteMany({
              where,
            });

            await tx.company.deleteMany({
              where,
            });

            await tx.user.deleteMany({
              where: {
                id: {
                  in: createdUserIds,
                },
              },
            });
          },
          {
            timeout: 30000,
          },
        );

        const remaining =
          await prisma.user.count({
            where: {
              id: {
                in: createdUserIds,
              },
            },
          });

        expect(remaining).toBe(0);
      } finally {
        await prisma.$disconnect();
      }
    }, 60000);

    // --------------------------------------------------
    // APPLICATION CREATION
    // --------------------------------------------------

    it(
      "creates an application from a confirmation",
      async () => {
        const company = "Fixture Alpha";

        const message = createMessage(
          company,
          "Thank you for applying.",
          APPLIED_AT,
        );

        expect(await send(message)).toBe(
          "CREATED",
        );

        const application =
          await prisma.application.findFirstOrThrow({
            where: {
              userId,

              company: {
                name: company,
              },
            },
          });

        expect(application.title).toBe(ROLE);

        expect(application.status).toBe(
          "APPLIED",
        );

        expect(application.appliedAt).toEqual(
          APPLIED_AT,
        );

        const email = await getEmail(message);

        expect(email.applicationId).toBe(
          application.id,
        );

        expect(email.processingStatus).toBe(
          "PROCESSED",
        );

        const classification =
          await getClassification(message);

        expect(
          classification.applicationId,
        ).toBe(application.id);

        expect(classification.type).toBe(
          "APPLICATION_CONFIRMATION",
        );
      },
      30000,
    );

    it(
      "prevents duplicate email imports",
      async () => {
        const message = createMessage(
          "Fixture Beta",
          "Thank you for applying.",
          APPLIED_AT,
        );

        expect(await send(message)).toBe(
          "CREATED",
        );

        expect(await send(message)).toBe(
          "DUPLICATE",
        );

        const count =
          await prisma.application.count({
            where: {
              userId,

              company: {
                name: "Fixture Beta",
              },
            },
          });

        expect(count).toBe(1);
      },
      30000,
    );

    // --------------------------------------------------
    // STATUS RECONCILIATION
    // --------------------------------------------------

    it(
      "automatically reconciles a rejection",
      async () => {
        const application =
          await createApplication(
            "Fixture Gamma",
          );

        const message = createMessage(
          "Fixture Gamma",
          "We have decided not to move forward with your application.",
        );

        expect(await send(message)).toBe(
          "MATCHED",
        );

        const updated =
          await getApplication(application.id);

        expect(updated.status).toBe(
          "REJECTED",
        );

        expect(updated.rejectedAt).toEqual(
          RESPONSE_AT,
        );

        expect(updated.firstResponseAt).toEqual(
          RESPONSE_AT,
        );

        expect(
          updated.statusHistory,
        ).toHaveLength(2);

        expect(
          updated.statusHistory[1],
        ).toMatchObject({
          previousStatus: "APPLIED",
          newStatus: "REJECTED",
          source: "EMAIL",
          changedAt: RESPONSE_AT,
        });
      },
      30000,
    );

    it(
      "reconciles screening and preserves the response milestone",
      async () => {
        const application =
          await createApplication(
            "Fixture Delta",
          );

        const message = createMessage(
          "Fixture Delta",
          "We would like to schedule an introductory call.",
        );

        expect(await send(message)).toBe(
          "MATCHED",
        );

        const updated =
          await getApplication(application.id);

        expect(updated.status).toBe(
          "SCREENING",
        );

        expect(updated.firstResponseAt).toEqual(
          RESPONSE_AT,
        );

        expect(
          updated.firstInterviewAt,
        ).toBeNull();
      },
      30000,
    );

    it(
      "reconciles interview requests",
      async () => {
        const application =
          await createApplication(
            "Fixture Epsilon",
            {
              status: "SCREENING",
            },
          );

        const message = createMessage(
          "Fixture Epsilon",
          "We would like to invite you to an interview.",
          INTERVIEW_AT,
        );

        expect(await send(message)).toBe(
          "MATCHED",
        );

        const updated =
          await getApplication(application.id);

        expect(updated.status).toBe(
          "INTERVIEWING",
        );

        expect(
          updated.firstInterviewAt,
        ).toEqual(INTERVIEW_AT);
      },
      30000,
    );

    it(
      "reconciles technical assessments",
      async () => {
        const application =
          await createApplication(
            "Fixture Zeta",
            {
              status: "INTERVIEWING",
            },
          );

        const message = createMessage(
          "Fixture Zeta",
          "Please complete your technical assessment.",
          ASSESSMENT_AT,
        );

        expect(await send(message)).toBe(
          "MATCHED",
        );

        const updated =
          await getApplication(application.id);

        expect(updated.status).toBe(
          "ASSESSMENT",
        );
      },
      30000,
    );

    it(
      "reconciles employment offers",
      async () => {
        const application =
          await createApplication(
            "Fixture Eta",
            {
              status: "FINAL_ROUND",
            },
          );

        const message = createMessage(
          "Fixture Eta",
          "We are pleased to offer you the position.",
          OFFER_AT,
        );

        expect(await send(message)).toBe(
          "MATCHED",
        );

        const updated =
          await getApplication(application.id);

        expect(updated.status).toBe("OFFER");

        expect(
          updated.offerReceivedAt,
        ).toEqual(OFFER_AT);
      },
      30000,
    );

    it(
      "preserves milestones across multiple transitions",
      async () => {
        const application =
          await createApplication(
            "Fixture Theta",
          );

        expect(
          await send(
            createMessage(
              "Fixture Theta",
              "We would like to schedule an introductory call.",
              RESPONSE_AT,
            ),
          ),
        ).toBe("MATCHED");

        expect(
          await send(
            createMessage(
              "Fixture Theta",
              "We would like to invite you to an interview.",
              INTERVIEW_AT,
            ),
          ),
        ).toBe("MATCHED");

        expect(
          await send(
            createMessage(
              "Fixture Theta",
              "We are pleased to offer you the position.",
              OFFER_AT,
            ),
          ),
        ).toBe("MATCHED");

        const updated =
          await getApplication(application.id);

        expect(updated.status).toBe("OFFER");

        expect(
          updated.firstResponseAt,
        ).toEqual(RESPONSE_AT);

        expect(
          updated.firstInterviewAt,
        ).toEqual(INTERVIEW_AT);

        expect(
          updated.offerReceivedAt,
        ).toEqual(OFFER_AT);

        expect(
          updated.statusHistory,
        ).toHaveLength(4);
      },
      60000,
    );

    // --------------------------------------------------
    // APPLICATION PROTECTION
    // --------------------------------------------------

    it(
      "does not overwrite a status with an older email",
      async () => {
        const application =
          await createApplication(
            "Fixture Iota",
            {
              status: "INTERVIEWING",
            },
          );

        const message = createMessage(
          "Fixture Iota",
          "We have decided not to move forward with your application.",
          OLD_EMAIL_AT,
        );

        expect(await send(message)).toBe(
          "REVIEW",
        );

        const updated =
          await getApplication(application.id);

        expect(updated.status).toBe(
          "INTERVIEWING",
        );

        expect(
          updated.statusHistory,
        ).toHaveLength(1);

        expect(
          await getReview(message),
        ).toMatchObject({
          status: "PENDING",
          applicationId: application.id,
        });
      },
      30000,
    );

    it(
      "protects ambiguous application matches",
      async () => {
        const first =
          await createApplication(
            "Fixture Kappa",
          );

        const second =
          await createApplication(
            "Fixture Kappa",
          );

        const message = createMessage(
          "Fixture Kappa",
          "We have decided not to move forward with your application.",
        );

        expect(await send(message)).toBe(
          "REVIEW",
        );

        expect(
          (await getApplication(first.id)).status,
        ).toBe("APPLIED");

        expect(
          (await getApplication(second.id)).status,
        ).toBe("APPLIED");

        expect(
          await getReview(message),
        ).toMatchObject({
          status: "PENDING",
          applicationId: null,
        });
      },
      30000,
    );

    it(
      "protects archived applications",
      async () => {
        const application =
          await createApplication(
            "Fixture Lambda",
            {
              archived: true,
            },
          );

        const message = createMessage(
          "Fixture Lambda",
          "We have decided not to move forward with your application.",
        );

        expect(await send(message)).toBe(
          "REVIEW",
        );

        const updated =
          await getApplication(application.id);

        expect(updated.status).toBe(
          "APPLIED",
        );

        expect(
          updated.archivedAt,
        ).not.toBeNull();
      },
      30000,
    );

    it(
      "protects accepted applications",
      async () => {
        const application =
          await createApplication(
            "Fixture Mu",
            {
              status: "ACCEPTED",
            },
          );

        const message = createMessage(
          "Fixture Mu",
          "We have decided not to move forward with your application.",
        );

        expect(await send(message)).toBe(
          "REVIEW",
        );

        expect(
          (
            await getApplication(application.id)
          ).status,
        ).toBe("ACCEPTED");
      },
      30000,
    );

    it(
      "prevents confirmation emails from resetting advanced statuses",
      async () => {
        const application =
          await createApplication(
            "Fixture Nu",
            {
              status: "INTERVIEWING",
            },
          );

        const message = createMessage(
          "Fixture Nu",
          "Thank you for applying.",
          RESPONSE_AT,
        );

        expect(await send(message)).toBe(
          "MATCHED",
        );

        const updated =
          await getApplication(application.id);

        expect(updated.status).toBe(
          "INTERVIEWING",
        );

        expect(
          updated.statusHistory,
        ).toHaveLength(1);
      },
      30000,
    );

    // --------------------------------------------------
    // AUTHORIZATION AND DATA ISOLATION
    // --------------------------------------------------

    it(
      "does not modify another user's applications",
      async () => {
        const application =
          await createApplication(
            "Fixture Xi",
            {
              ownerId: secondUserId,
            },
          );

        const message = createMessage(
          "Fixture Xi",
          "We have decided not to move forward with your application.",
        );

        expect(await send(message)).toBe(
          "REVIEW",
        );

        const updated =
          await getApplication(
            application.id,
            secondUserId,
          );

        expect(updated.status).toBe(
          "APPLIED",
        );

        expect(
          updated.statusHistory,
        ).toHaveLength(1);

        expect(
          await getReview(message),
        ).toMatchObject({
          applicationId: null,
        });
      },
      30000,
    );

    it(
      "rejects integrations owned by another user",
      async () => {
        const message = createMessage(
          "Fixture Omicron",
          "Thank you for applying.",
        );

        await expect(
          processEmail({
            userId: secondUserId,
            integrationId,
            message,
          }),
        ).rejects.toMatchObject({
          code: "INTEGRATION_NOT_FOUND",
        });

        const count =
          await prisma.emailMessage.count({
            where: {
              providerMessageId: message.id,
            },
          });

        expect(count).toBe(0);
      },
      30000,
    );

    it(
      "ignores unrelated messages",
      async () => {
        const message = createMessage(
          "Fixture Pi",
          "Your security code is 123456.",
          RESPONSE_AT,
          "Your verification code",
        );

        expect(await send(message)).toBe(
          "IGNORED",
        );

        const email = await getEmail(message);

        expect(email.processingStatus).toBe(
          "IGNORED",
        );

        expect(email.applicationId).toBeNull();
      },
      30000,
    );

    // --------------------------------------------------
    // PHASE 9.12 — END-TO-END EMAIL SAFETY
    // --------------------------------------------------

    it(
      "does not match applications using quoted email identities",
      async () => {
        const application =
          await createApplication(
            "Fixture Rho",
          );

        const message = createRawMessage(
          [
            "We have decided not to move forward with your application.",
            "",
            "On Monday someone wrote:",
            "Company: Fixture Rho",
            `Position: ${ROLE}`,
          ].join("\n"),
        );

        expect(await send(message)).toBe(
          "REVIEW",
        );

        const updated =
          await getApplication(application.id);

        expect(updated.status).toBe(
          "APPLIED",
        );

        expect(
          updated.statusHistory,
        ).toHaveLength(1);

        expect(
          updated.rejectedAt,
        ).toBeNull();

        const email = await getEmail(message);

        expect(email.applicationId).toBeNull();

        expect(email.processingStatus).toBe(
          "NEEDS_REVIEW",
        );

        const classification =
          await getClassification(message);

        expect(classification.type).toBe(
          "REJECTION",
        );

        expect(
          classification.extractedCompany,
        ).toBeNull();

        expect(
          classification.extractedTitle,
        ).toBeNull();

        expect(
          await getReview(message),
        ).toMatchObject({
          status: "PENDING",
          applicationId: null,
        });
      },
      30000,
    );

    it(
      "does not create applications from ambiguous rejection language",
      async () => {
        const company = "Fixture Sigma";

        const before =
          await prisma.application.count({
            where: {
              userId,
            },
          });

        const message = createMessage(
          company,
          "Thank you for applying. Unfortunately, this is not the outcome you hoped for.",
        );

        expect(await send(message)).toBe(
          "REVIEW",
        );

        const after =
          await prisma.application.count({
            where: {
              userId,
            },
          });

        expect(after).toBe(before);

        const classification =
          await getClassification(message);

        expect(classification.type).toBe(
          "UNKNOWN",
        );

        expect(
          classification.suggestedStatus,
        ).toBeNull();

        expect(
          await getReview(message),
        ).toMatchObject({
          status: "PENDING",
          applicationId: null,
        });

        const email = await getEmail(message);

        expect(email.processingStatus).toBe(
          "NEEDS_REVIEW",
        );
      },
      30000,
    );

    it(
      "does not create applications with conflicting company and role identities",
      async () => {
        const before =
          await prisma.application.count({
            where: {
              userId,
            },
          });

        const message = createRawMessage(
          [
            `Company: ${ROLE}`,
            `Position: ${ROLE}`,
            "",
            "Thank you for applying.",
          ].join("\n"),
          {
            subject: "Application confirmation",
          },
        );

        expect(await send(message)).toBe(
          "REVIEW",
        );

        const after =
          await prisma.application.count({
            where: {
              userId,
            },
          });

        expect(after).toBe(before);

        const classification =
          await getClassification(message);

        expect(classification.type).toBe(
          "APPLICATION_CONFIRMATION",
        );

        expect(
          classification.extractedCompany,
        ).toBeNull();

        expect(
          classification.extractedTitle,
        ).toBeNull();

        expect(
          await getReview(message),
        ).toMatchObject({
          status: "PENDING",
          applicationId: null,
          reason:
            "Company and role identities conflict",
        });

        const email = await getEmail(message);

        expect(email.processingStatus).toBe(
          "NEEDS_REVIEW",
        );
      },
      30000,
    );

    it(
      "does not change application status using quoted rejection language",
      async () => {
        const application =
          await createApplication(
            "Fixture Tau",
            {
              status: "INTERVIEWING",
            },
          );

        const message = createMessage(
          "Fixture Tau",
          [
            "Thank you for applying.",
            "",
            "On Monday someone wrote:",
            "We have decided not to move forward with your application.",
          ].join("\n"),
          RESPONSE_AT,
        );

        expect(await send(message)).toBe(
          "MATCHED",
        );

        const updated =
          await getApplication(application.id);

        expect(updated.status).toBe(
          "INTERVIEWING",
        );

        expect(
          updated.rejectedAt,
        ).toBeNull();

        expect(
          updated.statusHistory,
        ).toHaveLength(1);

        const classification =
          await getClassification(message);

        expect(classification.type).toBe(
          "APPLICATION_CONFIRMATION",
        );

        expect(
          classification.applicationId,
        ).toBe(application.id);

        const email = await getEmail(message);

        expect(email.applicationId).toBe(
          application.id,
        );

        expect(email.processingStatus).toBe(
          "PROCESSED",
        );

        expect(
          await getReview(message),
        ).toBeNull();
      },
      30000,
    );
  },
);