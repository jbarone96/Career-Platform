import "server-only";

import { prisma } from "@/server/db/client";

import type { ApplicationStatus } from
  "@/generated/prisma/client";

import type { ParsedGmailMessage } from
  "@/server/integrations/gmail/gmail.types";

import type { GmailSyncLease } from
  "@/server/integrations/gmail/gmail.sync.types";

import { GmailSyncError } from
  "@/server/integrations/gmail/gmail.sync.errors";

import { GMAIL_SYNC_CONFIG } from
  "@/server/integrations/gmail/gmail.constants";

import { classifyEmail } from "../classification/classifier";
import { sanitizeEmail } from "../classification/sanitize-email";
import { extractCompany } from "../extraction/company.extractor";
import { extractRole } from "../extraction/role.extractor";
import { matchApplication } from "../matching/application.matcher";

import {
  cleanExtractedCompany,
  cleanExtractedRole,
  normalizeCompanyName,
  normalizeRoleName,
} from "../matching/matching.utils";

import {
  reconcileApplicationStatus,
} from "./status-reconciliation";

interface ProcessEmailInput {
  userId: string;
  integrationId: string;
  message: ParsedGmailMessage;
  lease?: GmailSyncLease;
}

export type EmailProcessingResult =
  | "CREATED"
  | "MATCHED"
  | "REVIEW"
  | "IGNORED"
  | "DUPLICATE";

const RESPONSE_STATUSES =
  new Set<ApplicationStatus>([
    "ACKNOWLEDGED",
    "SCREENING",
    "INTERVIEWING",
    "ASSESSMENT",
    "FINAL_ROUND",
    "OFFER",
    "REJECTED",
  ]);

const INTERVIEW_STATUSES =
  new Set<ApplicationStatus>([
    "INTERVIEWING",
    "FINAL_ROUND",
  ]);

export async function processEmail({
  userId,
  integrationId,
  message,
  lease,
}: ProcessEmailInput): Promise<EmailProcessingResult> {
  if (
    lease &&
    (
      lease.userId !== userId ||
      lease.integrationId !== integrationId
    )
  ) {
    throw new GmailSyncError(
      "LEASE_LOST",
      "Invalid synchronization ownership.",
    );
  }

  const sanitized = sanitizeEmail(message);

  const classification =
    classifyEmail(sanitized);

  const extractedCompany =
    cleanExtractedCompany(
      extractCompany(sanitized),
    );

  const extractedRole =
    cleanExtractedRole(
      extractRole(sanitized),
      extractedCompany,
    );

  const identityConflict = Boolean(
    extractedCompany &&
    extractedRole &&
    normalizeCompanyName(extractedCompany) ===
      normalizeCompanyName(extractedRole),
  );

  const company =
    identityConflict ? null : extractedCompany;

  const role =
    identityConflict ? null : extractedRole;

  return prisma.$transaction(
    async (tx) => {
      // Serialize application mutations for this user.
      await tx.$queryRaw`
        SELECT pg_advisory_xact_lock(
          hashtext(${userId})
        )::text
      `;

      // Hold the integration row lock until this
      // transaction commits or rolls back.
      //
      // Lease acquisition, account reconnection,
      // and disconnection cannot replace ownership
      // while this transaction is processing.
      const lockedRows = await tx.$queryRaw<
        Array<{ id: string }>
      >`
        SELECT "id"
        FROM "email_integrations"
        WHERE "id" = ${integrationId}
          AND "userId" = ${userId}
        FOR UPDATE
      `;

      if (lockedRows.length !== 1) {
        throw new GmailSyncError(
          "INTEGRATION_NOT_FOUND",
          "Gmail integration was not found.",
        );
      }

      const integration =
        await tx.emailIntegration.findFirst({
          where: {
            id: integrationId,
            userId,
            status: "ACTIVE",
            provider: "GMAIL",
          },
          select: {
            id: true,
            syncLeaseId: true,
            syncLeaseExpiresAt: true,
            autoSyncEnabled: true,
          },
        });

      if (!integration) {
        throw new GmailSyncError(
          "INTEGRATION_INACTIVE",
          "Invalid Gmail integration.",
        );
      }

      if (lease) {
        const ownsLease =
          integration.syncLeaseId === lease.leaseId &&
          integration.syncLeaseExpiresAt !== null &&
          integration.syncLeaseExpiresAt.getTime() >
            Date.now();

        if (
          !ownsLease ||
          (
            lease.trigger !== "MANUAL" &&
            !integration.autoSyncEnabled
          )
        ) {
          throw new GmailSyncError(
            "LEASE_LOST",
            "Synchronization ownership changed.",
            true,
          );
        }
      } else if (integration.syncLeaseId) {
        throw new GmailSyncError(
          "SYNC_IN_PROGRESS",
          "Email processing requires the active synchronization lease.",
        );
      }

      const existing =
        await tx.emailMessage.findUnique({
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

      const emailMessage =
        await tx.emailMessage.create({
          data: {
            userId,
            integrationId,

            providerMessageId: message.id,
            providerThreadId: message.threadId,

            subject: message.subject,
            senderName: message.senderName,
            senderEmail: message.senderEmail,

            snippet:
              message.snippet.slice(0, 1000),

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

            suggestedStatus:
              classification.suggestedStatus,

            reasoning: classification.reasoning,

            extractedCompany: company,
            extractedTitle: role,

            classifierVersion:
              GMAIL_SYNC_CONFIG.classifierVersion,
          },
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

            suggestedStatus:
              classification.suggestedStatus,

            confidence:
              classification.confidence,

            reason,
            status: "PENDING",
          },
        });

        await tx.emailMessage.update({
          where: {
            id: emailMessage.id,
          },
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
          where: {
            id: emailMessage.id,
          },
          data: {
            applicationId,
            processingStatus: "PROCESSED",
            processedAt: new Date(),
          },
        });

        await tx.emailClassification.update({
          where: {
            id: classificationRecord.id,
          },
          data: {
            applicationId,
          },
        });
      }

      if (classification.type === "UNRELATED") {
        await tx.emailMessage.update({
          where: {
            id: emailMessage.id,
          },
          data: {
            processingStatus: "IGNORED",
            processedAt: new Date(),
          },
        });

        return "IGNORED";
      }

      if (identityConflict) {
        return queueForReview(
          "Company and role identities conflict",
        );
      }

      const match =
        await matchApplication(tx, {
          userId,
          company,
          role,
        });

      if (match.type === "AMBIGUOUS") {
        return queueForReview(
          "Multiple matching applications",
        );
      }

      if (
        match.type === "EXACT" &&
        match.application
      ) {
        const application =
          match.application;

        const latestStatusChange =
          await tx.applicationStatusHistory.findFirst({
            where: {
              userId,
              applicationId: application.id,
            },
            orderBy: {
              changedAt: "desc",
            },
            select: {
              changedAt: true,
            },
          });

        const decision =
          reconcileApplicationStatus({
            currentStatus:
              application.status,

            classification:
              classification.type,

            suggestedStatus:
              classification.suggestedStatus,

            confidence:
              classification.confidence,

            receivedAt:
              message.receivedAt,

            appliedAt:
              application.appliedAt,

            latestStatusChangedAt:
              latestStatusChange?.changedAt ??
              null,

            archivedAt:
              application.archivedAt,
          });

        if (decision.action === "REVIEW") {
          return queueForReview(
            decision.reason,
            application.id,
          );
        }

        if (decision.action === "ASSOCIATE") {
          await associateApplication(
            application.id,
          );

          return "MATCHED";
        }

        const status = decision.status;
        const receivedAt = message.receivedAt;

        const lastActivityAt =
          receivedAt >
          application.lastActivityAt
            ? receivedAt
            : application.lastActivityAt;

        const result =
          await tx.application.updateMany({
            where: {
              id: application.id,
              userId,
              archivedAt: null,

              status: application.status,
              updatedAt: application.updatedAt,
            },

            data: {
              status,
              lastActivityAt,

              firstResponseAt:
                application.firstResponseAt ??
                (
                  RESPONSE_STATUSES.has(status)
                    ? receivedAt
                    : null
                ),

              firstInterviewAt:
                application.firstInterviewAt ??
                (
                  INTERVIEW_STATUSES.has(status)
                    ? receivedAt
                    : null
                ),

              offerReceivedAt:
                application.offerReceivedAt ??
                (
                  status === "OFFER"
                    ? receivedAt
                    : null
                ),

              rejectedAt:
                application.rejectedAt ??
                (
                  status === "REJECTED"
                    ? receivedAt
                    : null
                ),
            },
          });

        if (result.count !== 1) {
          return queueForReview(
            "Application changed during email processing",
            application.id,
          );
        }

        await tx.applicationStatusHistory.create({
          data: {
            userId,
            applicationId: application.id,

            previousStatus:
              application.status,

            newStatus: status,

            source: "EMAIL",
            reason: decision.reason,
            changedAt: receivedAt,
          },
        });

        await associateApplication(
          application.id,
        );

        return "MATCHED";
      }

      // Only high-confidence confirmations
      // may automatically create applications.
      if (
        classification.type !==
          "APPLICATION_CONFIRMATION" ||
        !company ||
        !role ||
        classification.confidence < 0.95
      ) {
        return queueForReview(
          "Insufficient information for automatic import",
        );
      }

      const normalizedName =
        normalizeCompanyName(company);

      const normalizedTitle =
        normalizeRoleName(role);

      if (
        !normalizedName ||
        !normalizedTitle
      ) {
        return queueForReview(
          "Unable to normalize application identity",
        );
      }

      const companies =
        await tx.company.findMany({
          where: {
            userId,
          },
          select: {
            id: true,
            name: true,
            normalizedName: true,
          },
        });

      const matchingCompanies =
        companies.filter(
          (record) =>
            normalizeCompanyName(
              record.name,
            ) === normalizedName ||
            record.normalizedName ===
              normalizedName,
        );

      if (matchingCompanies.length > 1) {
        return queueForReview(
          "Multiple matching company records",
        );
      }

      const companyRecord =
        matchingCompanies[0] ??
        await tx.company.upsert({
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

      const application =
        await tx.application.create({
          data: {
            userId,
            companyId: companyRecord.id,

            title: role,
            normalizedTitle,

            status: "APPLIED",
            source: "OTHER",
            workLocation: "UNKNOWN",

            appliedAt: message.receivedAt,
            lastActivityAt:
              message.receivedAt,
          },
        });

      await tx.applicationStatusHistory.create({
        data: {
          userId,
          applicationId: application.id,

          newStatus: "APPLIED",
          source: "EMAIL",

          reason:
            "Imported from Gmail confirmation",

          changedAt: message.receivedAt,
        },
      });

      await associateApplication(
        application.id,
      );

      return "CREATED";
    },
    {
      timeout: 15000,
    },
  );
}