import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock("server-only", () => ({}));

import {
  extractCompany,
} from "@/server/email/extraction/company.extractor";

import {
  extractRole,
} from "@/server/email/extraction/role.extractor";

import {
  classifyEmail,
} from "@/server/email/classification/classifier";

import type {
  ParsedGmailMessage,
} from "@/server/integrations/gmail/gmail.types";

function createMessage(
  subject: string,
  body = "",
  senderName: string | null = null,
): ParsedGmailMessage {
  return {
    id: "extraction-test-message",
    threadId: "extraction-test-thread",
    subject,
    body,
    snippet: body.slice(0, 200),
    senderName,
    senderEmail: "recruiting@example.invalid",
    receivedAt: new Date(
      "2026-12-02T20:29:00Z",
    ),
  };
}

describe("Email company and role extraction", () => {
  it("extracts the company from the Gyga Force subject", () => {
    const message = createMessage(
      "Your application to Senior Frontend Software Engineer (Remote) at Gyga Force",
    );

    expect(extractCompany(message)).toBe(
      "Gyga Force",
    );
  });

  it("extracts the role from the Gyga Force subject", () => {
    const message = createMessage(
      "Your application to Senior Frontend Software Engineer (Remote) at Gyga Force",
    );

    expect(extractRole(message)).toBe(
      "Senior Frontend Software Engineer (Remote)",
    );
  });

  it("extracts role and company from application-for subjects", () => {
    const message = createMessage(
      "Your application for Senior Software Engineer at Hypori",
    );

    expect(extractCompany(message)).toBe(
      "Hypori",
    );

    expect(extractRole(message)).toBe(
      "Senior Software Engineer",
    );
  });

  it("extracts role and company without the Your prefix", () => {
    const message = createMessage(
      "Application for Frontend Engineer at LiveKit",
    );

    expect(extractCompany(message)).toBe(
      "LiveKit",
    );

    expect(extractRole(message)).toBe(
      "Frontend Engineer",
    );
  });

  it("extracts a company-only application subject", () => {
    const message = createMessage(
      "Your application to Bitwarden",
    );

    expect(extractCompany(message)).toBe(
      "Bitwarden",
    );

    expect(extractRole(message)).toBeNull();
  });

  it("extracts structured company and position fields", () => {
    const message = createMessage(
      "Application confirmation",
      [
        "Company: ClickUp",
        "Position: Senior Frontend Engineer",
        "",
        "Thank you for applying.",
      ].join("\n"),
    );

    expect(extractCompany(message)).toBe(
      "ClickUp",
    );

    expect(extractRole(message)).toBe(
      "Senior Frontend Engineer",
    );
  });

  it("preserves the company and role in thank-you subjects", () => {
    const message = createMessage(
      "Thank you for applying for Senior Software Engineer at Owner",
    );

    expect(extractCompany(message)).toBe(
      "Owner",
    );

    expect(extractRole(message)).toBe(
      "Senior Software Engineer",
    );
  });

  it("extracts identities from application-to body text", () => {
    const message = createMessage(
      "Application update",
      "Your application to Senior Frontend Engineer at Virtualitics",
    );

    expect(extractCompany(message)).toBe(
      "Virtualitics",
    );

    expect(extractRole(message)).toBe(
      "Senior Frontend Engineer",
    );
  });

  it("preserves sender-name fallback extraction", () => {
    const message = createMessage(
      "Application update",
      "",
      "Ramp Recruiting",
    );

    expect(extractCompany(message)).toBe(
      "Ramp",
    );

    expect(extractRole(message)).toBeNull();
  });

  it("does not infer confirmation solely from extracted identities", () => {
    const message = createMessage(
      "Your application to Senior Frontend Software Engineer (Remote) at Gyga Force",
    );

    expect(extractCompany(message)).toBe(
      "Gyga Force",
    );

    expect(extractRole(message)).toBe(
      "Senior Frontend Software Engineer (Remote)",
    );

    const classification = classifyEmail(message);

    expect(classification.type).toBe("UNKNOWN");

    expect(
      classification.suggestedStatus,
    ).toBeNull();
  });
});