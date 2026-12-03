import {
  describe,
  expect,
  it,
} from "vitest";

import { classifyEmail } from
  "@/server/email/classification/classifier";

import type { ParsedGmailMessage } from
  "@/server/integrations/gmail/gmail.types";

function classify(
  subject: string,
  body: string,
) {
  const message: ParsedGmailMessage = {
    id: "test-message",
    threadId: "test-thread",

    subject,

    senderName: "Recruiting Team",
    senderEmail: "recruiting@example.com",

    body,
    snippet: body.slice(0, 200),

    receivedAt:
      new Date("2026-12-01T12:00:00Z"),
  };

  return classifyEmail(message);
}

describe("email classification", () => {
  it("recognizes application confirmations", () => {
    expect(
      classify(
        "Application received",
        "Thank you for applying.",
      ),
    ).toMatchObject({
      type: "APPLICATION_CONFIRMATION",
      suggestedStatus: "APPLIED",
    });
  });

  it("recognizes explicit rejections", () => {
    expect(
      classify(
        "Application update",
        "We have decided not to move forward with your application.",
      ),
    ).toMatchObject({
      type: "REJECTION",
      suggestedStatus: "REJECTED",
    });
  });

  it("prioritizes rejection over confirmation language", () => {
    expect(
      classify(
        "Application update",
        "Thank you for applying. We have decided to pursue other candidates.",
      ),
    ).toMatchObject({
      type: "REJECTION",
    });
  });

  it("recognizes screening requests", () => {
    expect(
      classify(
        "Next steps",
        "We would like to schedule an introductory call.",
      ),
    ).toMatchObject({
      type: "SCREENING_REQUEST",
    });
  });

  it("recognizes interview requests", () => {
    expect(
      classify(
        "Interview invitation",
        "We would like to invite you to an interview.",
      ),
    ).toMatchObject({
      type: "INTERVIEW_REQUEST",
    });
  });

  it("recognizes interview confirmations", () => {
    expect(
      classify(
        "Interview confirmation",
        "Your interview has been scheduled.",
      ),
    ).toMatchObject({
      type: "INTERVIEW_CONFIRMATION",
    });
  });

  it("recognizes assessment requests", () => {
    expect(
      classify(
        "Technical assessment",
        "Please complete your technical assessment.",
      ),
    ).toMatchObject({
      type: "ASSESSMENT_REQUEST",
    });
  });

  it("recognizes explicit offers", () => {
    expect(
      classify(
        "Employment offer",
        "We are pleased to offer you the position.",
      ),
    ).toMatchObject({
      type: "OFFER",
    });
  });

  it("does not reject based on regret alone", () => {
    expect(
      classify(
        "Interview update",
        "We regret to inform you that your interviewer is unavailable.",
      ),
    ).toMatchObject({
      type: "UNKNOWN",
    });
  });

  it("does not classify generic assessment mentions", () => {
    expect(
      classify(
        "Hiring process",
        "Our hiring process may include a coding challenge.",
      ),
    ).toMatchObject({
      type: "UNKNOWN",
    });
  });

  it("reviews interview cancellations", () => {
    expect(
      classify(
        "Interview update",
        "Your interview has been cancelled.",
      ),
    ).toMatchObject({
      type: "UNKNOWN",
    });
  });

  it("reviews offer withdrawals", () => {
    expect(
      classify(
        "Offer update",
        "We must rescind our offer.",
      ),
    ).toMatchObject({
      type: "UNKNOWN",
    });
  });

  it("reviews conflicting hiring signals", () => {
    expect(
      classify(
        "Application update",
        [
          "We have decided not to move forward.",
          "We would like to invite you to an interview.",
        ].join("\n"),
      ),
    ).toMatchObject({
      type: "UNKNOWN",
    });
  });

  it("ignores quoted rejection history", () => {
    expect(
      classify(
        "Re: Application update",
        [
          "We would like to invite you to an interview.",
          "",
          "On Monday, Recruiter wrote:",
          "We have decided not to move forward.",
        ].join("\n"),
      ),
    ).toMatchObject({
      type: "INTERVIEW_REQUEST",
    });
  });

  it("ignores quoted lines", () => {
    expect(
      classify(
        "Next steps",
        [
          "We would like to invite you to an interview.",
          "> We have decided not to move forward.",
        ].join("\n"),
      ),
    ).toMatchObject({
      type: "INTERVIEW_REQUEST",
    });
  });

  it("reviews conditional rejection language", () => {
    expect(
      classify(
        "Hiring process",
        "If you are not selected, we will notify you.",
      ),
    ).toMatchObject({
      type: "UNKNOWN",
    });
  });

  it("recognizes recruiter outreach", () => {
    expect(
      classify(
        "New opportunity",
        "I came across your profile.",
      ),
    ).toMatchObject({
      type: "RECRUITER_OUTREACH",
      suggestedStatus: null,
    });
  });

  it("ignores verification codes", () => {
    expect(
      classify(
        "Your verification code",
        "Thank you for applying.",
      ),
    ).toMatchObject({
      type: "UNRELATED",
    });
  });
});