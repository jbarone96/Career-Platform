import "server-only";

import type { ParsedGmailMessage } from
  "@/server/integrations/gmail/gmail.types";

const SUBJECT_PATTERNS = [
  /received your application for\s+(.+?)(?:\s+at\s+.+)?[!.]?$/i,
  /thank(?:s| you) for applying to .+?\s+\|\s+(.+)$/i,
  /invitation to interview for:\s*(.+)$/i,
  /your application for\s+(.+?)\s+at\s+.+/i,
];

const BODY_PATTERNS = [
  /(?:job title|position title|role|position):[ \t]*([^\r\n]+)/i,

  /(?:we have|we['’]ve|we) received your application for\s+(?:the\s+)?([^\r\n]+)/i,

  /your application has been received for\s+(?:the\s+)?([^\r\n]+)/i,

  /thank(?:s| you) for applying (?:for|to)\s+(?:the\s+)?(.+?)\s+(?:position|role)\b/i,

  /received your application for\s+(?:the\s+)?(.+?)\s+(?:position|role)\b/i,

  /your application for\s+(?:the\s+)?(.+?)\s+(?:position|role)\b/i,

  /applying for\s+(?:the\s+)?(.+?)\s+at\s+/i,

  /interest in (?:the\s+)?(.+?)\s+(?:position|role)\b/i,

  /thank(?:s| you) for applying for\s+(?:the\s+)?([^\r\n]+)/i,

  /your application for\s+(?:the\s+)?([^\r\n]+)/i,

  /interest in the\s+([^\r\n]+)/i,
];

const ROLE_INDICATORS =
  /\b(engineer|developer|designer|architect|manager|director|analyst|specialist|consultant|lead|scientist|administrator|coordinator|recruiter|associate|intern|executive|technician|officer|researcher|representative|writer|accountant|assistant)\b/i;

function cleanRole(value: string): string | null {
  const cleaned = value
    .replace(/^[\s*•–—-]+/, "")
    .replace(
      /^.*?your application has been received for\s+(?:the\s+)?/i,
      "",
    )
    .replace(
      /^.*?we (?:have )?received your application for\s+(?:the\s+)?/i,
      "",
    )
    .split(/\s+and (?:we|our team|will)\b/i)[0]
    .split(/\s+we (?:will|are|have|appreciate|look forward)\b/i)[0]
    .split(/\s+if your\b/i)[0]
    .split(/\s+at our company\b/i)[0]
    .split(/(?:[.!?])\s+(?:We|Our|Thank|Your)\b/i)[0]
    .replace(/\s+(?:position|role|opening|opportunity)[.!]?$/i, "")
    .replace(/^[\s*•–—-]+|[\s*•]+$/g, "")
    .replace(/^the\s+/i, "")
    .replace(/[!?.]+$/, "")
    .replace(/\s+/g, " ")
    .trim();

  if (
    cleaned.length < 3 ||
    cleaned.length > 150 ||
    cleaned.split(/\s+/).length > 20 ||
    !ROLE_INDICATORS.test(cleaned) ||
    /\b(your application|thank you|good fit|reach out|has been received)\b/i.test(cleaned)
  ) {
    return null;
  }

  return cleaned;
}

export function extractRole(
  message: ParsedGmailMessage,
): string | null {
  for (const pattern of SUBJECT_PATTERNS) {
    const match = message.subject.match(pattern);

    if (match?.[1]) {
      const role = cleanRole(match[1]);

      if (role) return role;
    }
  }

  for (const pattern of BODY_PATTERNS) {
    const match = message.body.match(pattern);

    if (match?.[1]) {
      const role = cleanRole(match[1]);

      if (role) return role;
    }
  }

  return null;
}