import "server-only";

import type { ParsedGmailMessage } from
  "@/server/integrations/gmail/gmail.types";

import {
  cleanExtractedCompany,
} from "../matching/matching.utils";

const SUBJECT_PATTERNS = [
  /thank(?:s| you) for applying (?:to|at)\s+(.+)/i,

  /thank(?:s| you) for your interest in\s+(.+)/i,

  /(?:we['’]ve|we have|we) received your application (?:at|to)\s+(.+)/i,

  /your application was sent to\s+(.+)/i,

  /your application for .+?\s+at\s+(.+)/i,

  /an update from (.+?) about your application/i,

  /update on your application with\s+(.+)/i,

  /your application to\s+(.+)/i,

  /application update from\s+(.+)/i,

  /application confirmation from\s+(.+)/i,

  /application received\s*[-–—|:]\s*(.+)/i,

  /next steps with\s+(.+)/i,
];

const BODY_PATTERNS = [
  /(?:company name|employer):[ \t]*([^\r\n]+)/i,

  /(?:joining|join)\s+(?:our|the)\s+team\s+at\s+([^\r\n!?]+)/i,

  /(?:careers|recruiting|talent acquisition) team at\s+([^\r\n!?]+)/i,

  /thank(?:s| you) for applying (?:for|to)\s+.+?\s+at\s+([^\r\n!?]+)/i,

  /your application for .+?\s+at\s+([^\r\n!?]+)/i,

  /applying for .+?\s+at\s+([^\r\n!?]+)/i,

  /thank(?:s| you) for (?:your interest in|applying to)\s+([^\r\n!?]+)/i,

  /interest in (?:joining|working with)\s+([^\r\n!?]+)/i,

  /(?:the|our)\s+team\s+at\s+([^\r\n!?]+)/i,
];

const SENDER_PATTERNS = [
  /^(.+?)\s+(?:recruiting|recruitment|careers|talent acquisition|hiring)(?:\s+team)?$/i,

  /^(?:recruiting|recruitment|careers|talent acquisition|hiring)\s+(?:at|@)\s+(.+)$/i,

  /^(.+?)\s+(?:people team|talent team)$/i,
];

function extractFromPatterns(
  value: string,
  patterns: RegExp[],
): string | null {
  for (const pattern of patterns) {
    const match = value.match(pattern);

    if (!match?.[1]) continue;

    const company = cleanExtractedCompany(
      match[1],
    );

    if (company) return company;
  }

  return null;
}

export function extractCompany(
  message: ParsedGmailMessage,
): string | null {
  const subjectCompany = extractFromPatterns(
    message.subject ?? "",
    SUBJECT_PATTERNS,
  );

  if (subjectCompany) return subjectCompany;

  const bodyCompany = extractFromPatterns(
    message.body ?? "",
    BODY_PATTERNS,
  );

  if (bodyCompany) return bodyCompany;

  const senderCompany = extractFromPatterns(
    message.senderName ?? "",
    SENDER_PATTERNS,
  );

  if (senderCompany) return senderCompany;

  return null;
}