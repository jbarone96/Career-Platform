import "server-only";

import { subDays, format } from "date-fns";

import { getAuthorizedGmailClient } from "./gmail.auth";
import { GMAIL_SYNC_CONFIG } from "./gmail.constants";
import { parseGmailMessage } from "./gmail.parser";

import { extractCompany } from
  "@/server/email/extraction/company.extractor";

import { extractRole } from
  "@/server/email/extraction/role.extractor";

import { cleanExtractedRole } from
"@/server/email/matching/matching.utils";

import { classifyEmail } from
  "@/server/email/classification/classifier";

export async function previewGmailSync(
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

  const classifications: Record<string, number> = {};

  const messages: {
    id: string;
    subject: string;
    sender: string | null;
    receivedAt: string;
    classification: string;
    confidence: number;
    suggestedStatus: string | null;
    company: string | null;
    role: string | null;
  }[] = [];

  let failedMessages = 0;

  const concurrency = GMAIL_SYNC_CONFIG.concurrency;

  for (
    let index = 0;
    index < messageIds.length;
    index += concurrency
  ) {
    const batch = messageIds.slice(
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

        const message = parseGmailMessage(data);
        const classification = classifyEmail(message);
        const company = extractCompany(message);

        const role = cleanExtractedRole(
          extractRole(message),
          company,
        );

        return {
          id: message.id,
          subject: message.subject,
          sender: message.senderEmail,
          receivedAt: message.receivedAt.toISOString(),
          classification: classification.type,
          confidence: classification.confidence,
          suggestedStatus: classification.suggestedStatus,
          company,
          role,
        };
      }),
    );

    for (const result of results) {
      if (result.status === "rejected") {
        failedMessages++;
        continue;
      }

      const message = result.value;

      classifications[message.classification] =
        (classifications[message.classification] ?? 0) + 1;

      messages.push(message);
    }
  }

  return {
    matchedMessages: messageIds.length,
    processedMessages: messages.length,
    failedMessages,
    hasMore: Boolean(pageToken),
    lookbackDays: GMAIL_SYNC_CONFIG.initialLookbackDays,
    classifications,
    messages,
  };
}