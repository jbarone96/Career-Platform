import "server-only";

import { z } from "zod";
import { prisma } from "@/server/db/client";

import {
  ApplicationStatus,
  EmailClassificationType,
} from "@/generated/prisma/enums";

const reviewFields = {
  company: z.string().trim().min(1).max(200),
  title: z.string().trim().min(1).max(200),
  classification: z.enum(EmailClassificationType),
};

const approveReviewSchema = z.discriminatedUnion(
  "mode",
  [
    z.object({
      ...reviewFields,
      mode: z.literal("CREATE"),
      status: z.enum(ApplicationStatus),
    }),
    z.object({
      ...reviewFields,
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
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function getMilestones(
  status: ApplicationStatus,
  date: Date,
) {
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

  return {
    firstResponseAt: responseStatuses.includes(status)
      ? date
      : null,

    firstInterviewAt: [
      "INTERVIEWING",
      "FINAL_ROUND",
    ].includes(status)
      ? date
      : null,

    offerReceivedAt: [
      "OFFER",
      "ACCEPTED",
    ].includes(status)
      ? date
      : null,

    rejectedAt: status === "REJECTED" ? date : null,
    acceptedAt: status === "ACCEPTED" ? date : null,
    withdrawnAt: status === "WITHDRAWN" ? date : null,
  };
}

export async function approveEmailReview(
  userId: string,
  reviewId: string,
  input: unknown,
) {
  const data = approveReviewSchema.parse(input);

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
      const originalClassification =
        email.classifications[0];

      if (email.processingStatus !== "NEEDS_REVIEW") {
        throw new EmailReviewError(
          "This email is no longer awaiting review.",
        );
      }

      const now = new Date();
      const eventDate = email.receivedAt;

      let applicationId: string;

      if (data.mode === "CREATE") {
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
            },
            select: {
              id: true,
              title: true,
              normalizedTitle: true,
              archivedAt: true,
            },
          });

        const duplicates = existing.filter(
          (application) =>
            normalize(application.title) ===
              normalizedTitle ||
            application.normalizedTitle ===
              normalizedTitle,
        );

        if (duplicates.length > 0) {
          throw new EmailReviewError(
            duplicates.some(
              (application) => application.archivedAt,
            )
              ? "A matching archived application exists."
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

              status: data.status,
              source: "OTHER",
              workLocation: "UNKNOWN",

              appliedAt:
                data.classification ===
                  "APPLICATION_CONFIRMATION" &&
                data.status !== "SAVED"
                  ? eventDate
                  : null,

              lastActivityAt: eventDate,

              ...getMilestones(
                data.status,
                eventDate,
              ),
            },
          });

        await tx.applicationStatusHistory.create({
          data: {
            userId,
            applicationId: application.id,
            newStatus: data.status,
            source: "EMAIL",
            reason: "Created through manual Gmail review",
            changedAt: eventDate,
          },
        });

        applicationId = application.id;
      } else {
        const application =
          await tx.application.findFirst({
            where: {
              id: data.applicationId,
              userId,
              archivedAt: null,
            },
            include: {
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
            "This email is already linked to another application.",
          );
        }

        applicationId = application.id;

        const nextStatus =
          data.status ?? application.status;

        const shouldChangeStatus =
          nextStatus !== application.status;

        const lastStatusChange =
          application.statusHistory[0]?.changedAt;

        if (
          shouldChangeStatus &&
          lastStatusChange &&
          eventDate < lastStatusChange
        ) {
          throw new EmailReviewError(
            "This email predates the latest status change. Link it without changing the application status.",
          );
        }

        const milestones = getMilestones(
          nextStatus,
          eventDate,
        );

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

            ...(data.classification ===
              "APPLICATION_CONFIRMATION" &&
            !application.appliedAt &&
            nextStatus !== "SAVED"
              ? {
                  appliedAt: eventDate,
                }
              : {}),

            ...(shouldChangeStatus
              ? {
                  status: nextStatus,

                  firstResponseAt:
                    application.firstResponseAt ??
                    milestones.firstResponseAt,

                  firstInterviewAt:
                    application.firstInterviewAt ??
                    milestones.firstInterviewAt,

                  offerReceivedAt:
                    application.offerReceivedAt ??
                    milestones.offerReceivedAt,

                  rejectedAt:
                    application.rejectedAt ??
                    milestones.rejectedAt,

                  acceptedAt:
                    application.acceptedAt ??
                    milestones.acceptedAt,

                  withdrawnAt:
                    application.withdrawnAt ??
                    milestones.withdrawnAt,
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
              reason: "Status approved through manual Gmail review",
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

      // Preserve the original classifier output.
      // Store the human correction as a separate record.
      await tx.emailClassification.create({
        data: {
          userId,
          emailMessageId: email.id,
          applicationId,

          type: data.classification,
          confidence: 1,

          extractedCompany: data.company,
          extractedTitle: data.title,
          suggestedStatus: data.status ?? null,

          classifierVersion: "manual-review-v1",
          reasoning: "Classification confirmed or corrected by user",

          extractedData: {
            source: "MANUAL_REVIEW",
            originalClassificationId:
              originalClassification?.id ?? null,
            originalClassification:
              originalClassification?.type ?? null,
            originalConfidence:
              originalClassification?.confidence ?? null,
          },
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
            suggestedCompany: data.company,
            suggestedTitle: data.title,
            suggestedStatus: data.status ?? null,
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

      const resolved =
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

      if (resolved.count !== 1) {
        throw new EmailReviewError(
          "This review has already been resolved.",
        );
      }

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