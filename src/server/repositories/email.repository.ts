import "server-only";

import { prisma } from "@/server/db/client";

import type {
  EmailReviewQueueData,
} from "@/features/inbox/inbox.types";

export async function getEmailReviewQueue(
  userId: string,
): Promise<EmailReviewQueueData> {
  const [
    reviews,
    applications,
    counts,
  ] = await Promise.all([
    prisma.emailReviewItem.findMany({
      where: {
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
      orderBy: [
        {
          emailMessage: {
            receivedAt: "desc",
          },
        },
        {
          id: "desc",
        },
      ],
    }),

    prisma.application.findMany({
      where: {
        userId,
        archivedAt: null,
      },
      select: {
        id: true,
        title: true,
        status: true,
        appliedAt: true,
        company: {
          select: {
            name: true,
          },
        },
      },
      orderBy: [
        {
          company: {
            name: "asc",
          },
        },
        {
          title: "asc",
        },
      ],
    }),

    prisma.emailReviewItem.groupBy({
      by: ["status"],
      where: {
        userId,
      },
      _count: {
        _all: true,
      },
    }),
  ]);

  const countFor = (status: string) =>
    counts.find(
      (item) => item.status === status,
    )?._count._all ?? 0;

  return {
    items: reviews.map((review) => ({
      id: review.id,
      emailMessageId: review.emailMessageId,
      applicationId: review.applicationId,

      subject: review.emailMessage.subject,
      senderName: review.emailMessage.senderName,
      senderEmail: review.emailMessage.senderEmail,
      snippet: review.emailMessage.snippet,

      receivedAt:
        review.emailMessage.receivedAt.toISOString(),

      classification:
        review.emailMessage.classifications[0]?.type ??
        null,

      suggestedCompany: review.suggestedCompany,
      suggestedTitle: review.suggestedTitle,
      suggestedStatus: review.suggestedStatus,

      confidence: review.confidence,
      reason: review.reason,
    })),

    applications: applications.map(
      (application) => ({
        id: application.id,
        company: application.company.name,
        title: application.title,
        status: application.status,
        appliedAt:
          application.appliedAt?.toISOString() ??
          null,
      }),
    ),

    counts: {
      pending: countFor("PENDING"),
      approved: countFor("APPROVED"),
      dismissed:
        countFor("DISMISSED") +
        countFor("REJECTED"),
    },
  };
}