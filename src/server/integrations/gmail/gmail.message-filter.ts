import "server-only";

import type { gmail_v1 } from "googleapis";

const EXCLUDED_LABELS = new Set([
  "SPAM",
  "TRASH",
  "SENT",
  "DRAFT",
]);

const RELEVANT_SUBJECT_PATTERNS = [
  /\bapplications?\b/i,
  /\bapplying\b/i,
  /\bapplied\b/i,
  /\binterviews?\b/i,
  /\bnext\s+steps?\b/i,
  /\brecruit(?:er|ing|ment)\b/i,
  /\bassessments?\b/i,
  /\bcandidacy\b/i,
  /\bjob\s+offers?\b/i,
  /\bemployment\s+offers?\b/i,
  /\btechnical\s+screen\b/i,
  /\bphone\s+screen\b/i,
  /\bjob\s+opportunit(?:y|ies)\b/i,
  /\bhiring\s+process\b/i,
  /\byour\s+interest\b/i,
  /\bcareer\s+opportunit(?:y|ies)\b/i,
  /\bposition\s+update\b/i,
  /\btalent\s+acquisition\b/i,
];

const RELEVANT_SENDER_PATTERNS = [
  /greenhouse\.io\b/i,
  /lever\.co\b/i,
  /ashbyhq\.com\b/i,
  /myworkday\.com\b/i,
  /workday\.com\b/i,
  /smartrecruiters\.com\b/i,
  /icims\.com\b/i,
  /jobvite\.com\b/i,
  /bamboohr\.com\b/i,
  /workablemail\.com\b/i,
  /recruiting/i,
  /recruitment/i,
  /talentacquisition/i,
];

export function getGmailMessageHeader(
  message: gmail_v1.Schema$Message,
  headerName: string,
): string {
  const normalizedName =
    headerName.toLowerCase();

  return (
    message.payload?.headers?.find(
      (header) =>
        header.name?.toLowerCase() ===
        normalizedName,
    )?.value ?? ""
  );
}

export function isExcludedGmailMessage(
  message: gmail_v1.Schema$Message,
): boolean {
  return (message.labelIds ?? []).some(
    (label) => EXCLUDED_LABELS.has(label),
  );
}

export function isPotentialJobEmail(
  message: gmail_v1.Schema$Message,
): boolean {
  if (isExcludedGmailMessage(message)) {
    return false;
  }

  const subject = getGmailMessageHeader(
    message,
    "Subject",
  );

  const sender = getGmailMessageHeader(
    message,
    "From",
  );

  if (
    RELEVANT_SUBJECT_PATTERNS.some(
      (pattern) => pattern.test(subject),
    )
  ) {
    return true;
  }

  return RELEVANT_SENDER_PATTERNS.some(
    (pattern) => pattern.test(sender),
  );
}

export async function getGmailMessageMetadata(
  gmail: gmail_v1.Gmail,
  messageId: string,
): Promise<gmail_v1.Schema$Message> {
  const { data } = await gmail.users.messages.get({
    userId: "me",
    id: messageId,
    format: "metadata",
    metadataHeaders: [
      "Subject",
      "From",
    ],
  });

  return data;
}