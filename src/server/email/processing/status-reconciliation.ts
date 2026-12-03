import type {
  ApplicationStatus,
  EmailClassificationType,
} from "@/generated/prisma/client";

interface ReconciliationInput {
  currentStatus: ApplicationStatus;

  classification: EmailClassificationType;
  suggestedStatus: ApplicationStatus | null;
  confidence: number;

  receivedAt: Date;
  appliedAt: Date | null;
  latestStatusChangedAt: Date | null;

  archivedAt: Date | null;
}

export type ReconciliationDecision =
  | {
      action: "UPDATE";
      status: ApplicationStatus;
      reason: string;
    }
  | {
      action: "ASSOCIATE";
      reason: string;
    }
  | {
      action: "REVIEW";
      reason: string;
    };

const DAY_MS = 24 * 60 * 60 * 1000;

const TERMINAL_STATUSES =
  new Set<ApplicationStatus>([
    "ACCEPTED",
    "REJECTED",
    "WITHDRAWN",
    "GHOSTED",
  ]);

const AUTOMATIC_RULES: Partial<
  Record<
    EmailClassificationType,
    {
      status: ApplicationStatus;
      confidence: number;
    }
  >
> = {
  APPLICATION_CONFIRMATION: {
    status: "APPLIED",
    confidence: 0.95,
  },

  SCREENING_REQUEST: {
    status: "SCREENING",
    confidence: 0.90,
  },

  INTERVIEW_REQUEST: {
    status: "INTERVIEWING",
    confidence: 0.90,
  },

  INTERVIEW_CONFIRMATION: {
    status: "INTERVIEWING",
    confidence: 0.95,
  },

  ASSESSMENT_REQUEST: {
    status: "ASSESSMENT",
    confidence: 0.85,
  },

  REJECTION: {
    status: "REJECTED",
    confidence: 0.95,
  },

  OFFER: {
    status: "OFFER",
    confidence: 0.95,
  },
};

const ALLOWED_TRANSITIONS: Record<
  ApplicationStatus,
  readonly ApplicationStatus[]
> = {
  SAVED: [
    "APPLIED",
  ],

  APPLIED: [
    "SCREENING",
    "INTERVIEWING",
    "ASSESSMENT",
    "OFFER",
    "REJECTED",
  ],

  ACKNOWLEDGED: [
    "SCREENING",
    "INTERVIEWING",
    "ASSESSMENT",
    "OFFER",
    "REJECTED",
  ],

  SCREENING: [
    "INTERVIEWING",
    "ASSESSMENT",
    "OFFER",
    "REJECTED",
  ],

  INTERVIEWING: [
    "ASSESSMENT",
    "OFFER",
    "REJECTED",
  ],

  ASSESSMENT: [
    "INTERVIEWING",
    "OFFER",
    "REJECTED",
  ],

  FINAL_ROUND: [
    "OFFER",
    "REJECTED",
  ],

  OFFER: [],

  ACCEPTED: [],
  REJECTED: [],
  WITHDRAWN: [],
  GHOSTED: [],
};

function review(
  reason: string,
): ReconciliationDecision {
  return {
    action: "REVIEW",
    reason,
  };
}

function associate(
  reason: string,
): ReconciliationDecision {
  return {
    action: "ASSOCIATE",
    reason,
  };
}

export function reconcileApplicationStatus(
  input: ReconciliationInput,
): ReconciliationDecision {
  if (input.archivedAt) {
    return review(
      "Matching application is archived",
    );
  }

  const rule =
    AUTOMATIC_RULES[input.classification];

  if (!rule) {
    return review(
      "Classification requires manual review",
    );
  }

  if (
    !Number.isFinite(input.confidence) ||
    input.confidence < rule.confidence
  ) {
    return review(
      "Classification confidence is below automatic threshold",
    );
  }

  if (
    input.suggestedStatus !== rule.status
  ) {
    return review(
      "Classification and suggested status disagree",
    );
  }

  const receivedTime =
    input.receivedAt.getTime();

  if (!Number.isFinite(receivedTime)) {
    return review(
      "Invalid email received date",
    );
  }

  // Confirmations may be associated with applications
  // without resetting an already advanced status.
  if (
    input.classification ===
    "APPLICATION_CONFIRMATION"
  ) {
    if (
      input.appliedAt &&
      Math.abs(
        receivedTime -
        input.appliedAt.getTime(),
      ) <= 3 * DAY_MS
    ) {
      return associate(
        "Confirmation matches existing application date",
      );
    }

    return review(
      "Confirmation may belong to a different application",
    );
  }

  if (!input.appliedAt) {
    return review(
      "Application date is unknown",
    );
  }

  if (
    receivedTime <
    input.appliedAt.getTime()
  ) {
    return review(
      "Email predates the application",
    );
  }

  if (
    input.currentStatus === rule.status
  ) {
    return associate(
      "Application already has the suggested status",
    );
  }

  if (
    TERMINAL_STATUSES.has(
      input.currentStatus,
    )
  ) {
    return review(
      "Application has a protected terminal status",
    );
  }

  if (!input.latestStatusChangedAt) {
    return review(
      "Application status history is unavailable",
    );
  }

  if (
    receivedTime <=
    input.latestStatusChangedAt.getTime()
  ) {
    return review(
      "Email is not newer than the latest status change",
    );
  }

  const allowed =
    ALLOWED_TRANSITIONS[
      input.currentStatus
    ];

  if (!allowed.includes(rule.status)) {
    return review(
      `Unsafe status transition: ${input.currentStatus} to ${rule.status}`,
    );
  }

  return {
    action: "UPDATE",
    status: rule.status,
    reason:
      `Automatically reconciled ${input.classification.toLowerCase()} email`,
  };
}