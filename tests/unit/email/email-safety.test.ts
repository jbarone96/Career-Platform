import { describe, expect, it } from "vitest";

import { sanitizeEmail } from
  "@/server/email/classification/sanitize-email";

import { classifyEmail } from
  "@/server/email/classification/classifier";

import type { ParsedGmailMessage } from
  "@/server/integrations/gmail/gmail.types";

function message(
  body: string,
  snippet = body,
): ParsedGmailMessage {
  return {
    id: "fixture",
    threadId: null,

    subject: "Application update",

    senderName: null,
    senderEmail: null,

    body,
    snippet,

    receivedAt:
      new Date("2026-11-21T12:00:00Z"),
  };
}

describe("Email safety", () => {
  it.each([
    "On Monday someone wrote:",
    "On Monday\nsomeone wrote:",
    "-----Original Message-----",
    "---------- Forwarded message ---------",
    "Begin forwarded message:",
    "From: someone@example.invalid\nSent: Monday",
  ])(
    "removes history after %s",
    (separator) => {
      const clean = sanitizeEmail(
        message(
          `Current message\n${separator}\nCompany: Old Employer\nPosition: Old Engineer`,
        ),
      );

      expect(clean.body).toBe(
        "Current message",
      );

      expect(clean.snippet).toBe(
        "Current message",
      );
    },
  );

  it("removes quoted lines", () => {
    const clean = sanitizeEmail(
      message(
        "Current message\n> Company: Old Employer",
      ),
    );

    expect(clean.body).toBe(
      "Current message",
    );
  });

  it("does not restore history from the snippet", () => {
    const clean = sanitizeEmail(
      message(
        "On Monday someone wrote:\nThank you for applying.",
        "Thank you for applying.",
      ),
    );

    expect(clean.body).toBe("");
    expect(clean.snippet).toBe("");

    expect(
      classifyEmail(clean).type,
    ).toBe("UNKNOWN");
  });

  it("uses snippet when body is absent", () => {
    const clean = sanitizeEmail(
      message("", "Current message"),
    );

    expect(clean.body).toBe(
      "Current message",
    );
  });

  it("routes uncertain rejection to review", () => {
    const result = classifyEmail(
      message(
        "Thank you for applying. Unfortunately, this is not the outcome you hoped for.",
      ),
    );

    expect(result.type).toBe("UNKNOWN");
    expect(result.suggestedStatus).toBeNull();
  });

  it("preserves definitive rejection", () => {
    const result = classifyEmail(
      message(
        "We have decided not to move forward with your application.",
      ),
    );

    expect(result.type).toBe("REJECTION");

    expect(result.suggestedStatus).toBe(
      "REJECTED",
    );
  });

  it("preserves ordinary confirmation", () => {
    const result = classifyEmail(
      message(
        "Thank you for applying.",
      ),
    );

    expect(result.type).toBe(
      "APPLICATION_CONFIRMATION",
    );

    expect(result.suggestedStatus).toBe(
      "APPLIED",
    );
  });
});