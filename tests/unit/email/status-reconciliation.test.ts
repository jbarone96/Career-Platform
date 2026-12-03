import {
  describe,
  expect,
  it,
} from "vitest";

import {
  reconcileApplicationStatus,
} from "@/server/email/processing/status-reconciliation";

type Input = Parameters<
  typeof reconcileApplicationStatus
>[0];

const base: Input = {
  currentStatus: "APPLIED",

  classification: "REJECTION",
  suggestedStatus: "REJECTED",
  confidence: 0.95,

  appliedAt:
    new Date("2026-11-20T12:00:00Z"),

  latestStatusChangedAt:
    new Date("2026-11-20T12:00:00Z"),

  receivedAt:
    new Date("2026-12-01T12:00:00Z"),

  archivedAt: null,
};

function reconcile(
  overrides: Partial<Input> = {},
) {
  return reconcileApplicationStatus({
    ...base,
    ...overrides,
  });
}

describe("automatic status reconciliation", () => {
  it("automatically processes a rejection", () => {
    expect(reconcile()).toMatchObject({
      action: "UPDATE",
      status: "REJECTED",
    });
  });

  it("automatically processes screening", () => {
    expect(
      reconcile({
        classification: "SCREENING_REQUEST",
        suggestedStatus: "SCREENING",
        confidence: 0.90,
      }),
    ).toMatchObject({
      action: "UPDATE",
      status: "SCREENING",
    });
  });

  it("advances screening to interviewing", () => {
    expect(
      reconcile({
        currentStatus: "SCREENING",
        classification: "INTERVIEW_REQUEST",
        suggestedStatus: "INTERVIEWING",
        confidence: 0.90,
      }),
    ).toMatchObject({
      action: "UPDATE",
      status: "INTERVIEWING",
    });
  });

  it("processes interview confirmations", () => {
    expect(
      reconcile({
        classification:
          "INTERVIEW_CONFIRMATION",

        suggestedStatus: "INTERVIEWING",
        confidence: 0.95,
      }),
    ).toMatchObject({
      action: "UPDATE",
      status: "INTERVIEWING",
    });
  });

  it("advances interviewing to assessment", () => {
    expect(
      reconcile({
        currentStatus: "INTERVIEWING",
        classification: "ASSESSMENT_REQUEST",
        suggestedStatus: "ASSESSMENT",
        confidence: 0.85,
      }),
    ).toMatchObject({
      action: "UPDATE",
      status: "ASSESSMENT",
    });
  });

  it("advances assessment to interviewing", () => {
    expect(
      reconcile({
        currentStatus: "ASSESSMENT",
        classification: "INTERVIEW_REQUEST",
        suggestedStatus: "INTERVIEWING",
        confidence: 0.90,
      }),
    ).toMatchObject({
      action: "UPDATE",
      status: "INTERVIEWING",
    });
  });

  it("advances final round to offer", () => {
    expect(
      reconcile({
        currentStatus: "FINAL_ROUND",
        classification: "OFFER",
        suggestedStatus: "OFFER",
        confidence: 0.95,
      }),
    ).toMatchObject({
      action: "UPDATE",
      status: "OFFER",
    });
  });

  it("allows rejection after interviewing", () => {
    expect(
      reconcile({
        currentStatus: "INTERVIEWING",
      }),
    ).toMatchObject({
      action: "UPDATE",
      status: "REJECTED",
    });
  });

  it("associates duplicate status updates", () => {
    expect(
      reconcile({
        currentStatus: "REJECTED",
      }),
    ).toMatchObject({
      action: "ASSOCIATE",
    });
  });

  it("associates a nearby confirmation without regression", () => {
    expect(
      reconcile({
        currentStatus: "INTERVIEWING",

        classification:
          "APPLICATION_CONFIRMATION",

        suggestedStatus: "APPLIED",

        receivedAt:
          new Date("2026-11-21T12:00:00Z"),
      }),
    ).toMatchObject({
      action: "ASSOCIATE",
    });
  });

  it("reviews distant application confirmations", () => {
    expect(
      reconcile({
        classification:
          "APPLICATION_CONFIRMATION",

        suggestedStatus: "APPLIED",
      }),
    ).toMatchObject({
      action: "REVIEW",
    });
  });

  it("rejects low confidence transitions", () => {
    expect(
      reconcile({
        confidence: 0.50,
      }),
    ).toMatchObject({
      action: "REVIEW",
    });
  });

  it("rejects invalid confidence values", () => {
    expect(
      reconcile({
        confidence: Number.NaN,
      }),
    ).toMatchObject({
      action: "REVIEW",
    });
  });

  it("rejects conflicting suggested statuses", () => {
    expect(
      reconcile({
        suggestedStatus: "OFFER",
      }),
    ).toMatchObject({
      action: "REVIEW",
    });
  });

  it("protects archived applications", () => {
    expect(
      reconcile({
        archivedAt: new Date(),
      }),
    ).toMatchObject({
      action: "REVIEW",
    });
  });

  it("protects accepted applications", () => {
    expect(
      reconcile({
        currentStatus: "ACCEPTED",
      }),
    ).toMatchObject({
      action: "REVIEW",
    });
  });

  it("protects withdrawn applications", () => {
    expect(
      reconcile({
        currentStatus: "WITHDRAWN",
      }),
    ).toMatchObject({
      action: "REVIEW",
    });
  });

  it("protects ghosted applications", () => {
    expect(
      reconcile({
        currentStatus: "GHOSTED",
      }),
    ).toMatchObject({
      action: "REVIEW",
    });
  });

  it("does not reopen rejected applications", () => {
    expect(
      reconcile({
        currentStatus: "REJECTED",
        classification: "INTERVIEW_REQUEST",
        suggestedStatus: "INTERVIEWING",
        confidence: 0.90,
      }),
    ).toMatchObject({
      action: "REVIEW",
    });
  });

  it("protects existing offers", () => {
    expect(
      reconcile({
        currentStatus: "OFFER",
      }),
    ).toMatchObject({
      action: "REVIEW",
    });
  });

  it("prevents final round regression", () => {
    expect(
      reconcile({
        currentStatus: "FINAL_ROUND",
        classification: "SCREENING_REQUEST",
        suggestedStatus: "SCREENING",
        confidence: 0.90,
      }),
    ).toMatchObject({
      action: "REVIEW",
    });
  });

  it("reviews emails older than the application", () => {
    expect(
      reconcile({
        receivedAt:
          new Date("2026-11-19T12:00:00Z"),
      }),
    ).toMatchObject({
      action: "REVIEW",
    });
  });

  it("reviews emails older than the latest status", () => {
    expect(
      reconcile({
        latestStatusChangedAt:
          new Date("2026-12-02T12:00:00Z"),
      }),
    ).toMatchObject({
      action: "REVIEW",
    });
  });

  it("reviews equal status timestamps", () => {
    expect(
      reconcile({
        latestStatusChangedAt:
          base.receivedAt,
      }),
    ).toMatchObject({
      action: "REVIEW",
    });
  });

  it("reviews missing application dates", () => {
    expect(
      reconcile({
        appliedAt: null,
      }),
    ).toMatchObject({
      action: "REVIEW",
    });
  });

  it("reviews missing status history", () => {
    expect(
      reconcile({
        latestStatusChangedAt: null,
      }),
    ).toMatchObject({
      action: "REVIEW",
    });
  });

  it("reviews unknown classifications", () => {
    expect(
      reconcile({
        classification: "UNKNOWN",
        suggestedStatus: null,
        confidence: 0,
      }),
    ).toMatchObject({
      action: "REVIEW",
    });
  });

  it("reviews unsolicited recruiter outreach", () => {
    expect(
      reconcile({
        classification: "RECRUITER_OUTREACH",
        suggestedStatus: null,
        confidence: 0.75,
      }),
    ).toMatchObject({
      action: "REVIEW",
    });
  });
});