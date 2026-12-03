import type { ParsedGmailMessage } from
  "@/server/integrations/gmail/gmail.types";

import type { ClassificationResult } from
  "./classification.types";

import { EMAIL_PATTERNS } from "./patterns";
import { CLASSIFICATION_RULES } from "./rules";
import { sanitizeEmail } from "./sanitize-email";

const uncertainRejection =
  /\b(?:unfortunately|regret to inform|not (?:be )?(?:moving|move|proceeding|proceed|advancing|advance) forward|other candidates|not selected|unsuccessful|no longer (?:considering|under consideration))\b/i;

const conditionalUpdate =
  /\b(?:if|should)\s+(?:we|you|your application)\b[^.!?\n]{0,160}\b(?:offer|interview|reject|selected|move forward|assessment)\b/i;

function unknown(
  reasoning: string,
): ClassificationResult {
  return {
    type: "UNKNOWN",
    confidence: 0,
    suggestedStatus: null,
    reasoning,
  };
}

export function classifyEmail(
  message: ParsedGmailMessage,
): ClassificationResult {
  if (
    EMAIL_PATTERNS.unrelated.some(
      (pattern) => pattern.test(message.subject),
    )
  ) {
    return {
      type: "UNRELATED",
      confidence: 0.95,
      suggestedStatus: null,
      reasoning: "Matched unrelated email subject",
    };
  }

  const sanitized = sanitizeEmail(message);

  const text = [
    sanitized.subject,
    sanitized.body,
  ].join("\n");

  if (
    EMAIL_PATTERNS.ambiguous.some(
      (pattern) => pattern.test(text),
    ) ||
    conditionalUpdate.test(text)
  ) {
    return unknown(
      "Email contains cancellation, conditional, or ambiguous language",
    );
  }

  const matchedRules = CLASSIFICATION_RULES.filter(
    (rule) =>
      rule.patterns.some(
        (pattern) => pattern.test(text),
      ),
  );

  if (!matchedRules.length) {
    return unknown(
      "No recognized classification pattern",
    );
  }

  if (
    uncertainRejection.test(text) &&
    !matchedRules.some(
      (rule) => rule.type === "REJECTION",
    )
  ) {
    return unknown(
      "Possible rejection without a definitive rejection pattern",
    );
  }

  // Application confirmations and recruiter outreach
  // can appear alongside more specific hiring updates.

  const actionableRules = matchedRules.filter(
    (rule) =>
      rule.type !== "APPLICATION_CONFIRMATION" &&
      rule.type !== "RECRUITER_OUTREACH",
  );

  const distinctStatuses = new Set(
    actionableRules.map((rule) => rule.status),
  );

  if (distinctStatuses.size > 1) {
    return unknown(
      "Conflicting hiring status signals detected",
    );
  }

  const rule =
    actionableRules[0] ?? matchedRules[0];

  return {
    type: rule.type,
    confidence: rule.confidence,
    suggestedStatus: rule.status,
    reasoning:
      `Matched ${rule.type.toLowerCase()} pattern`,
  };
}