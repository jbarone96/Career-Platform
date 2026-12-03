import "server-only";

import type { ParsedGmailMessage } from
  "@/server/integrations/gmail/gmail.types";

import {
  cleanExtractedRole,
} from "../matching/matching.utils";

const SUBJECT_PATTERNS = [
  // Application subjects containing a role and company.
  /\b(?:your\s+)?application (?:to|for)\s+(.+)\s+at\s+.+$/i,

  /thank(?:s| you) for applying (?:to|for)\s+(.+)\s+at\s+.+$/i,

  /received your application for\s+(.+?)(?:\s+at\s+.+)?[!.]?$/i,

  /thank(?:s| you) for applying to .+?\s+\|\s+(.+)$/i,

  /invitation to interview for:\s*(.+)$/i,

  /application for\s+(.+?)\s+(?:position|role)\b/i,

  /interview (?:request|invitation)\s*[-–—:|]\s*(.+)$/i,

  /application received\s*[-–—:|]\s*(.+)$/i,

  /update on your application for\s+(.+)$/i,

  /regarding your application for\s+(.+)$/i,

  /thank(?:s| you) for applying for\s+(.+)$/i,
];

const BODY_PATTERNS = [
  // Structured fields are generally the most reliable.
  /(?:job title|position title|role|position):[ \t]*([^\r\n]+)/i,

  // Bounded phrases take priority over entire lines.
  /thank(?:s| you) for applying (?:for|to)\s+(?:the\s+)?(.+?)\s+(?:position|role|opening|opportunity)\b/i,

  /received your application for\s+(?:the\s+)?(.+?)\s+(?:position|role|opening|opportunity)\b/i,

  /your application for\s+(?:the\s+)?(.+?)\s+(?:position|role|opening|opportunity)\b/i,

  /interest in (?:the\s+)?(.+?)\s+(?:position|role|opening|opportunity)\b/i,

  /applying for\s+(?:the\s+)?(.+?)\s+at\s+/i,

  /application (?:for|to)\s+(?:the\s+)?(.+?)\s+at\s+/i,

  /interview for\s+(?:the\s+)?(.+?)\s+(?:position|role|opening)\b/i,

  /consideration for\s+(?:the\s+)?(.+?)\s+(?:position|role|opening)\b/i,

  // Broader fallback patterns.
  /(?:we have|we['’]ve|we) received your application for\s+(?:the\s+)?([^\r\n]+)/i,

  /your application has been received for\s+(?:the\s+)?([^\r\n]+)/i,

  /thank(?:s| you) for applying for\s+(?:the\s+)?([^\r\n]+)/i,

  /your application for\s+(?:the\s+)?([^\r\n]+)/i,

  /interest in the\s+([^\r\n]+)/i,
];

function extractFromPatterns(
  value: string,
  patterns: RegExp[],
): string | null {
  for (const pattern of patterns) {
    const match = value.match(pattern);

    if (!match?.[1]) continue;

    const role = cleanExtractedRole(
      match[1],
    );

    if (role) return role;
  }

  return null;
}

export function extractRole(
  message: ParsedGmailMessage,
): string | null {
  const subjectRole = extractFromPatterns(
    message.subject ?? "",
    SUBJECT_PATTERNS,
  );

  if (subjectRole) return subjectRole;

  const bodyRole = extractFromPatterns(
    message.body ?? "",
    BODY_PATTERNS,
  );

  if (bodyRole) return bodyRole;

  return null;
}