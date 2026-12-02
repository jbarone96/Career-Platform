import "server-only";

import type { ParsedGmailMessage } from
  "@/server/integrations/gmail/gmail.types";

const SUBJECT_PATTERNS = [
  /thank(?:s| you) for applying (?:to|at)\s+(.+)/i,
  /(?:we['’]ve|we have|we) received your application (?:at|to)\s+(.+)/i,
  /your application was sent to\s+(.+)/i,
  /your application for .+?\s+at\s+(.+)/i,
  /an update from (.+?) about your application/i,
  /update on your application with\s+(.+)/i,
  /your application to\s+(.+)/i,
];

const BODY_PATTERNS = [
  /thank(?:s| you) for (?:your interest in|applying to)\s+([^\r\n!.]+)/i,

  /your application for .+?\s+at\s+([^\r\n!.]+)/i,

  /applying for .+?\s+at\s+([^\r\n!.]+)/i,

  /(?:company name|employer):[ \t]*([^\r\n]+)/i,

  /(?:careers|recruiting|talent acquisition) team at\s+([^\r\n!.]+)/i,
];

function cleanCompany(value: string): string | null {
  const cleaned = value
    .split(/\s+\|\s+/)[0]
    .split(/\s+for the\b/i)[0]
    .split(/\s+and (?:we|our)\b/i)[0]
    .split(/\s+we (?:will|are|have)\b/i)[0]
    .replace(/[!?.]+$/, "")
    .replace(/\s+/g, " ")
    .trim();

  if (
    cleaned.length < 2 ||
    cleaned.length > 100 ||
    cleaned.split(/\s+/).length > 8 ||
    /^(our company|our team|us|the position|our organization)$/i.test(cleaned) ||
    /\b(your application|thank you|we will|your interest)\b/i.test(cleaned)
  ) {
    return null;
  }

  return cleaned;
}

export function extractCompany(
  message: ParsedGmailMessage,
): string | null {
  for (const pattern of SUBJECT_PATTERNS) {
    const match = message.subject.match(pattern);

    if (match?.[1]) {
      const company = cleanCompany(match[1]);

      if (company) {
        return company.replace(/,\s*[^,]+$/, "").trim();
      }
    }
  }

  for (const pattern of BODY_PATTERNS) {
    const match = message.body.match(pattern);

    if (match?.[1]) {
      const company = cleanCompany(match[1]);

      if (company) return company;
    }
  }

  return null;
}