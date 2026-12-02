import "server-only";

import { prisma } from "@/server/db/client";

import type { ParsedGmailMessage } from
  "@/server/integrations/gmail/gmail.types";

import { GMAIL_SYNC_CONFIG } from
  "@/server/integrations/gmail/gmail.constants";

import { classifyEmail } from "../classification/classifier";
import { extractCompany } from "../extraction/company.extractor";
import { extractRole } from "../extraction/role.extractor";
import { matchApplication } from "../matching/application.matcher";
import { cleanExtractedRole } from "../matching/matching.utils";

interface ProcessEmailInput {
  userId: string;
  integrationId: string;
  message: ParsedGmailMessage;
}

export type EmailProcessingResult =
  | "CREATED"
  | "MATCHED"
  | "REVIEW"
  | "IGNORED"
  | "DUPLICATE";

export async function processEmail({
  userId,
  integrationId,
  message,
}: ProcessEmailInput): Promise<EmailProcessingResult> {
  const classification = classifyEmail(message);

  const company = extractCompany(message);

  const role = cleanExtractedRole(
    extractRole(message),
    company,
  );

  return prisma.$transaction(async (tx) => {
    const integration = await tx.emailIntegration.findFirst({
      where: {
        id: integrationId,
        userId,
        status: "ACTIVE",
        provider: "GMAIL",
      },
      select: { id: true },
    });

    if (!integration) {
      throw new Error("Invalid Gmail integration");
    }

    // Serialize imports for this user to prevent concurrent
    // synchronization runs from creating duplicate applications.
    await tx.$queryRaw`
      SELECT pg_advisory_xact_lock(hashtext(${userId}))::text
    `;

    const existing = await tx.emailMessage.findUnique({
      where: {
        integrationId_providerMessageId: {
          integrationId,
          providerMessageId: message.id,
        },
      },
    });

    if (existing) {
      return "DUPLICATE";
    }

    const emailMessage = await tx.emailMessage.create({
      data: {
        userId,
        integrationId,
        providerMessageId: message.id,
        providerThreadId: message.threadId,
        subject: message.subject,
        senderName: message.senderName,
        senderEmail: message.senderEmail,
        receivedAt: message.receivedAt,
        processingStatus: "PROCESSING",
      },
    });

    const classificationRecord =
      await tx.emailClassification.create({
        data: {
          userId,
          emailMessageId: emailMessage.id,
          type: classification.type,
          confidence: classification.confidence,
          suggestedStatus: classification.suggestedStatus,
          reasoning: classification.reasoning,
          extractedCompany: company,
          extractedTitle: role,
          classifierVersion:
            GMAIL_SYNC_CONFIG.classifierVersion,
        },
      });

    if (classification.type === "UNRELATED") {
      await tx.emailMessage.update({
        where: { id: emailMessage.id },
        data: {
          processingStatus: "IGNORED",
          processedAt: new Date(),
        },
      });

      return "IGNORED";
    }

    const match = await matchApplication(tx, {
      userId,
      company,
      role,
    });

    async function queueForReview(
      reason: string,
      applicationId?: string,
    ): Promise<EmailProcessingResult> {
      await tx.emailReviewItem.create({
        data: {
          userId,
          emailMessageId: emailMessage.id,
          applicationId,
          suggestedCompany: company,
          suggestedTitle: role,
          suggestedStatus: classification.suggestedStatus,
          confidence: classification.confidence,
          reason,
          status: "PENDING",
        },
      });

      await tx.emailMessage.update({
        where: { id: emailMessage.id },
        data: {
          processingStatus: "NEEDS_REVIEW",
          processedAt: new Date(),
        },
      });

      return "REVIEW";
    }

    async function associateApplication(
      applicationId: string,
    ) {
      await tx.emailMessage.update({
        where: { id: emailMessage.id },
        data: {
          applicationId,
          processingStatus: "PROCESSED",
          processedAt: new Date(),
        },
      });

      await tx.emailClassification.update({
        where: { id: classificationRecord.id },
        data: { applicationId },
      });
    }

    if (match.type === "AMBIGUOUS") {
      return queueForReview(
        "Multiple matching applications",
      );
    }

    if (match.type === "EXACT" && match.application) {
      const application = match.application;

      if (application.archivedAt) {
        return queueForReview(
          "Matching application is archived",
          application.id,
        );
      }

      if (
        classification.type === "APPLICATION_CONFIRMATION" &&
        application.appliedAt &&
        Math.abs(
          application.appliedAt.getTime() -
          message.receivedAt.getTime(),
        ) <= 3 * 24 * 60 * 60 * 1000
      ) {
        await associateApplication(application.id);

        return "MATCHED";
      }

      return queueForReview(
        "Existing application requires confirmation of identity or status change",
        application.id,
      );
    }

    if (
      classification.type !== "APPLICATION_CONFIRMATION" ||
      !company ||
      !role ||
      classification.confidence < 0.95
    ) {
      return queueForReview(
        "Insufficient information for automatic import",
      );
    }

    const normalizedName = company
      .trim()
      .replace(/\s+/g, " ")
      .toLowerCase();

    const companyRecord = await tx.company.upsert({
      where: {
        userId_normalizedName: {
          userId,
          normalizedName,
        },
      },
      update: {},
      create: {
        userId,
        name: company,
        normalizedName,
      },
    });

    const application = await tx.application.create({
      data: {
        userId,
        companyId: companyRecord.id,
        title: role,
        normalizedTitle: role
          .trim()
          .replace(/\s+/g, " ")
          .toLowerCase(),

        status: "APPLIED",
        source: "OTHER",
        workLocation: "UNKNOWN",

        appliedAt: message.receivedAt,
        lastActivityAt: message.receivedAt,
      },
    });

    await tx.applicationStatusHistory.create({
      data: {
        userId,
        applicationId: application.id,
        newStatus: "APPLIED",
        source: "EMAIL",
        reason: "Imported from Gmail confirmation",
        changedAt: message.receivedAt,
      },
    });

    await associateApplication(application.id);

    return "CREATED";
  }, {
    timeout: 15000,
  });
}