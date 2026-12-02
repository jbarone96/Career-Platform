import "server-only";

import { z } from "zod";

import { prisma } from "@/server/db/client";

import {
  ApplicationStatus,
} from "@/generated/prisma/enums";

const approveReviewSchema = z.discriminatedUnion(
  "mode",
  [
    z.object({
      mode: z.literal("CREATE"),
      company: z.string().trim().min(1).max(200),
      title: z.string().trim().min(1).max(200),
    }),

    z.object({
      mode: z.literal("LINK"),
      applicationId: z.string().min(1),
      status: z.enum(ApplicationStatus).optional(),
    }),
  ],
);

export class EmailReviewError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmailReviewError";
  }
}

function normalize(value: string) {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export async function approveEmailReview(
  userId: string,
  reviewId: string,
  input: unknown,
) {
  const data = approveReviewSchema.parse(input);

  return prisma.$transaction(
    async (tx) => {
      // Use the same user-level lock as the Gmail importer.
      await tx.$queryRaw`
        SELECT pg_advisory_xact_lock(
          hashtext(${userId})
        )::text
      `;

      const review =
        await tx.emailReviewItem.findFirst({
          where: {
            id: reviewId,
            userId,
            status: "PENDING",
          },
          include: {
            emailMessage: {
              include: {
                classifications: {
                  orderBy: {
                    createdAt: "desc",
                  },
                  take: 1,
                },
              },
            },
          },
        });

      if (!review) {
        throw new EmailReviewError(
          "This review has already been resolved or does not exist.",
        );
      }

      const email = review.emailMessage;
      const classification = email.classifications[0];

      if (email.processingStatus !== "NEEDS_REVIEW") {
        throw new EmailReviewError(
          "This email is no longer awaiting review.",
        );
      }

      const now = new Date();

      let applicationId: string;
      let resolvedCompany: string;
      let resolvedTitle: string;

      if (data.mode === "CREATE") {
        if (
          classification?.type !==
          "APPLICATION_CONFIRMATION"
        ) {
          throw new EmailReviewError(
            "Only application confirmations can create new applications. Link this email to an existing application instead.",
          );
        }

        if (email.applicationId) {
          throw new EmailReviewError(
            "This email is already associated with an application.",
          );
        }

        const normalizedName = normalize(data.company);
        const normalizedTitle = normalize(data.title);

        const existing =
          await tx.application.findMany({
            where: {
              userId,
              company: {
                normalizedName,
              },
              OR: [
                {
                  normalizedTitle,
                },
                {
                  title: {
                    equals: data.title,
                    mode: "insensitive",
                  },
                },
              ],
            },
            select: {
              id: true,
              archivedAt: true,
            },
          });

        if (existing.length > 0) {
          throw new EmailReviewError(
            existing.some(
              (application) => application.archivedAt,
            )
              ? "A matching archived application exists. Review that record before importing another."
              : "A matching application already exists. Select Link existing application instead.",
          );
        }

        const company = await tx.company.upsert({
          where: {
            userId_normalizedName: {
              userId,
              normalizedName,
            },
          },
          update: {},
          create: {
            userId,
            name: data.company,
            normalizedName,
          },
        });

        const application =
          await tx.application.create({
            data: {
              userId,
              companyId: company.id,

              title: data.title,
              normalizedTitle,

              status: "APPLIED",
              source: "OTHER",
              workLocation: "UNKNOWN",

              appliedAt: email.receivedAt,
              lastActivityAt: email.receivedAt,
            },
          });

        await tx.applicationStatusHistory.create({
          data: {
            userId,
            applicationId: application.id,
            newStatus: "APPLIED",
            source: "EMAIL",
            reason: "Imported from approved Gmail review",
            changedAt: email.receivedAt,
          },
        });

        applicationId = application.id;
        resolvedCompany = company.name;
        resolvedTitle = application.title;
      } else {
        const application =
          await tx.application.findFirst({
            where: {
              id: data.applicationId,
              userId,
              archivedAt: null,
            },
            include: {
              company: true,
              statusHistory: {
                orderBy: {
                  changedAt: "desc",
                },
                take: 1,
              },
            },
          });

        if (!application) {
          throw new EmailReviewError(
            "The selected application does not exist or has been archived.",
          );
        }

        if (
          email.applicationId &&
          email.applicationId !== application.id
        ) {
          throw new EmailReviewError(
            "This email is already linked to a different application.",
          );
        }

        applicationId = application.id;
        resolvedCompany = application.company.name;
        resolvedTitle = application.title;

        const lastStatusChange =
          application.statusHistory[0]?.changedAt;

        const shouldChangeStatus =
          data.status !== undefined &&
          data.status !== application.status;

        if (
          shouldChangeStatus &&
          lastStatusChange &&
          email.receivedAt.getTime() <
            lastStatusChange.getTime()
        ) {
          throw new EmailReviewError(
            "This email predates the latest status change. Link it without changing the application status.",
          );
        }

        const eventDate = email.receivedAt;

        const responseStatuses: ApplicationStatus[] = [
          "ACKNOWLEDGED",
          "SCREENING",
          "INTERVIEWING",
          "ASSESSMENT",
          "FINAL_ROUND",
          "OFFER",
          "ACCEPTED",
          "REJECTED",
        ];

        const nextStatus =
          data.status ?? application.status;

        await tx.application.update({
          where: {
            userId_id: {
              userId,
              id: application.id,
            },
            archivedAt: null,
            updatedAt: application.updatedAt,
          },
          data: {
            lastActivityAt:
              application.lastActivityAt > eventDate
                ? application.lastActivityAt
                : eventDate,

            ...(shouldChangeStatus
              ? {
                  status: nextStatus,

                  firstResponseAt:
                    application.firstResponseAt ??
                    (responseStatuses.includes(nextStatus)
                      ? eventDate
                      : null),

                  firstInterviewAt:
                    application.firstInterviewAt ??
                    ([
                      "INTERVIEWING",
                      "FINAL_ROUND",
                    ].includes(nextStatus)
                      ? eventDate
                      : null),

                  offerReceivedAt:
                    application.offerReceivedAt ??
                    ([
                      "OFFER",
                      "ACCEPTED",
                    ].includes(nextStatus)
                      ? eventDate
                      : null),

                  rejectedAt:
                    application.rejectedAt ??
                    (nextStatus === "REJECTED"
                      ? eventDate
                      : null),

                  acceptedAt:
                    application.acceptedAt ??
                    (nextStatus === "ACCEPTED"
                      ? eventDate
                      : null),

                  withdrawnAt:
                    application.withdrawnAt ??
                    (nextStatus === "WITHDRAWN"
                      ? eventDate
                      : null),
                }
              : {}),
          },
        });

        if (shouldChangeStatus) {
          await tx.applicationStatusHistory.create({
            data: {
              userId,
              applicationId: application.id,
              previousStatus: application.status,
              newStatus: nextStatus,
              source: "EMAIL",
              reason: "Status change approved from Gmail review",
              changedAt: eventDate,
            },
          });
        }
      }

      await tx.emailMessage.update({
        where: {
          userId_id: {
            userId,
            id: email.id,
          },
        },
        data: {
          applicationId,
          processingStatus: "PROCESSED",
          processedAt: now,
          lastError: null,
        },
      });

      await tx.emailClassification.updateMany({
        where: {
          userId,
          emailMessageId: email.id,
        },
        data: {
          applicationId,
        },
      });

      const resolved =
        await tx.emailReviewItem.updateMany({
          where: {
            id: reviewId,
            userId,
            status: "PENDING",
          },
          data: {
            applicationId,
            status: "APPROVED",
            suggestedCompany: resolvedCompany,
            suggestedTitle: resolvedTitle,
            reviewedAt: now,
          },
        });

      if (resolved.count !== 1) {
        throw new EmailReviewError(
          "This review has already been resolved.",
        );
      }

      return {
        applicationId,
      };
    },
    {
      timeout: 15000,
    },
  );
}

export async function dismissEmailReview(
  userId: string,
  reviewId: string,
) {
  return prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`
        SELECT pg_advisory_xact_lock(
          hashtext(${userId})
        )::text
      `;

      const review =
        await tx.emailReviewItem.findFirst({
          where: {
            id: reviewId,
            userId,
            status: "PENDING",
          },
          include: {
            emailMessage: true,
          },
        });

      if (!review) {
        throw new EmailReviewError(
          "This review has already been resolved.",
        );
      }

      if (
        review.emailMessage.processingStatus !==
        "NEEDS_REVIEW"
      ) {
        throw new EmailReviewError(
          "This email is no longer awaiting review.",
        );
      }

      const now = new Date();

      await tx.emailReviewItem.updateMany({
        where: {
          id: reviewId,
          userId,
          status: "PENDING",
        },
        data: {
          status: "DISMISSED",
          reviewedAt: now,
        },
      });

      await tx.emailMessage.update({
        where: {
          userId_id: {
            userId,
            id: review.emailMessageId,
          },
        },
        data: {
          processingStatus:
            review.emailMessage.applicationId
              ? "PROCESSED"
              : "IGNORED",

          processedAt: now,
          lastError: null,
        },
      });
    },
    {
      timeout: 15000,
    },
  );
}