import "server-only";

import type { ParsedGmailMessage } from
  "@/server/integrations/gmail/gmail.types";

import type { ClassificationResult } from
  "./classification.types";

import { EMAIL_PATTERNS } from "./patterns";

interface ClassificationRule {
  patterns: readonly RegExp[];
  type: ClassificationResult["type"];
  status: ClassificationResult["suggestedStatus"];
  confidence: number;
}

const RULES: ClassificationRule[] = [
  {
    patterns: EMAIL_PATTERNS.rejection,
    type: "REJECTION",
    status: "REJECTED",
    confidence: 0.95,
  },
  {
    patterns: EMAIL_PATTERNS.offer,
    type: "OFFER",
    status: "OFFER",
    confidence: 0.95,
  },
  {
    patterns: EMAIL_PATTERNS.interviewConfirmation,
    type: "INTERVIEW_CONFIRMATION",
    status: "INTERVIEWING",
    confidence: 0.95,
  },
  {
    patterns: EMAIL_PATTERNS.interviewRequest,
    type: "INTERVIEW_REQUEST",
    status: "INTERVIEWING",
    confidence: 0.90,
  },
  {
    patterns: EMAIL_PATTERNS.screening,
    type: "SCREENING_REQUEST",
    status: "SCREENING",
    confidence: 0.90,
  },
  {
    patterns: EMAIL_PATTERNS.assessment,
    type: "ASSESSMENT_REQUEST",
    status: "ASSESSMENT",
    confidence: 0.85,
  },
  {
    patterns: EMAIL_PATTERNS.applicationConfirmation,
    type: "APPLICATION_CONFIRMATION",
    status: "APPLIED",
    confidence: 0.95,
  },
  {
    patterns: EMAIL_PATTERNS.recruiterOutreach,
    type: "RECRUITER_OUTREACH",
    status: null,
    confidence: 0.75,
  },
];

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
  const text = [
    message.subject,
    message.body || message.snippet,
  ].join("\n");

  for (const rule of RULES) {
    const matched = rule.patterns.find(
      (pattern) => pattern.test(text),
    );

    if (matched) {
      return {
        type: rule.type,
        confidence: rule.confidence,
        suggestedStatus: rule.status,
        reasoning: `Matched ${rule.type.toLowerCase()} pattern`,
      };
    }
  }

  return {
    type: "UNKNOWN",
    confidence: 0,
    suggestedStatus: null,
    reasoning: "No recognized classification pattern",
  };
}