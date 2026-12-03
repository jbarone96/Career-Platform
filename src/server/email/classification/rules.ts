import type { ClassificationResult } from "./classification.types";
import { EMAIL_PATTERNS } from "./patterns";

export interface ClassificationRule {
  patterns: readonly RegExp[];
  type: ClassificationResult["type"];
  status: ClassificationResult["suggestedStatus"];
  confidence: number;
}

export const CLASSIFICATION_RULES: ClassificationRule[] = [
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