import "server-only";

import { subDays, format } from "date-fns";

import { prisma } from "@/server/db/client";

import { getAuthorizedGmailClient } from "./gmail.auth";
import { GMAIL_SYNC_CONFIG } from "./gmail.constants";
import { parseGmailMessage } from "./gmail.parser";

import {
  processEmail,
} from "@/server/email/processing/email.processor";

import type { ParsedGmailMessage } from "./gmail.types";

export async function syncGmail(
  userId: string,
  integrationId: string,
) {
  const { gmail } = await getAuthorizedGmailClient(
    userId,
    integrationId,
  );

  const after = format(
    subDays(
      new Date(),
      GMAIL_SYNC_CONFIG.initialLookbackDays,
    ),
    "yyyy/MM/dd",
  );

  const query = [
    `after:${after}`,
    "-in:spam",
    "-in:trash",
    "-in:sent",
    "{",
    'subject:"application"',
    'subject:"thank you for applying"',
    'subject:"thanks for applying"',
    'subject:"interview"',
    'subject:"next steps"',
    'subject:"recruiter"',
    'subject:"assessment"',
    'subject:"candidacy"',
    'subject:"job offer"',
    "}",
  ].join(" ");

  const messageIds: string[] = [];

  let pageToken: string | undefined;

  do {
    const remaining =
      GMAIL_SYNC_CONFIG.maxMessagesPerSync -
      messageIds.length;

    const { data } = await gmail.users.messages.list({
      userId: "me",
      q: query,
      maxResults: Math.min(
        GMAIL_SYNC_CONFIG.pageSize,
        remaining,
      ),
      pageToken,
    });

    for (const message of data.messages ?? []) {
      if (message.id) {
        messageIds.push(message.id);
      }
    }

    pageToken = data.nextPageToken ?? undefined;
  } while (
    pageToken &&
    messageIds.length <
      GMAIL_SYNC_CONFIG.maxMessagesPerSync
  );

  const uniqueIds = [...new Set(messageIds)];

  const existingMessages =
    await prisma.emailMessage.findMany({
      where: {
        userId,
        integrationId,
        providerMessageId: {
          in: uniqueIds,
        },
      },
      select: {
        providerMessageId: true,
      },
    });

  const existingIds = new Set(
    existingMessages.map(
      (message) => message.providerMessageId,
    ),
  );

  const pendingIds = uniqueIds.filter(
    (id) => !existingIds.has(id),
  );

  const summary = {
    matchedMessages: uniqueIds.length,
    createdApplications: 0,
    matchedApplications: 0,
    needsReview: 0,
    ignored: 0,
    duplicates: uniqueIds.length - pendingIds.length,
    failed: 0,
    hasMore: Boolean(pageToken),
    lookbackDays: GMAIL_SYNC_CONFIG.initialLookbackDays,
  };

  const messages: ParsedGmailMessage[] = [];

  const concurrency = GMAIL_SYNC_CONFIG.concurrency;

  for (
    let index = 0;
    index < pendingIds.length;
    index += concurrency
  ) {
    const batch = pendingIds.slice(
      index,
      index + concurrency,
    );

    const results = await Promise.allSettled(
      batch.map(async (id) => {
        const { data } = await gmail.users.messages.get({
          userId: "me",
          id,
          format: "full",
        });

        return parseGmailMessage(data);
      }),
    );

    for (const result of results) {
      if (result.status === "fulfilled") {
        messages.push(result.value);
      } else {
        summary.failed++;
      }
    }
  }

  // Process older confirmations before newer responses.
  messages.sort(
    (a, b) =>
      a.receivedAt.getTime() - b.receivedAt.getTime(),
  );

  for (const message of messages) {
    try {
      const result = await processEmail({
        userId,
        integrationId,
        message,
      });

      switch (result) {
        case "CREATED":
          summary.createdApplications++;
          break;

        case "MATCHED":
          summary.matchedApplications++;
          break;

        case "REVIEW":
          summary.needsReview++;
          break;

        case "IGNORED":
          summary.ignored++;
          break;

        case "DUPLICATE":
          summary.duplicates++;
          break;
      }
    } catch (error) {
      summary.failed++;

      console.error(
        "Email processing failed:",
        error instanceof Error
          ? error.name
          : "Unknown error",
      );
    }
  }

  await prisma.emailIntegration.update({
    where: {
      userId_id: {
        userId,
        id: integrationId,
      },
    },
    data: {
      ...(summary.failed === 0 && !summary.hasMore
        ? { lastSyncedAt: new Date() }
        : {}),
      lastError: summary.failed
        ? `${summary.failed} messages failed to process`
        : summary.hasMore
          ? "Additional messages remain"
          : null,
    },
  });

  return summary;
}