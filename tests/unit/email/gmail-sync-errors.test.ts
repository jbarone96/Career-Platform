import {
  describe,
  expect,
  it,
} from "vitest";

import {
  GmailSyncError,
  getGmailErrorStatus,
  isValidSyncHistoryId,
  normalizeGmailSyncError,
} from "@/server/integrations/gmail/gmail.sync.errors";

describe("Gmail synchronization errors", () => {
  it("preserves structured synchronization errors", () => {
    const error = new GmailSyncError(
      "LEASE_LOST",
      "Lease expired.",
      true,
    );

    expect(
      normalizeGmailSyncError(error),
    ).toBe(error);
  });

  it("extracts HTTP status from Google responses", () => {
    expect(
      getGmailErrorStatus({
        response: {
          status: 403,
        },
      }),
    ).toBe(403);
  });

  it("extracts numeric string status codes", () => {
    expect(
      getGmailErrorStatus({
        code: "429",
      }),
    ).toBe(429);
  });

  it("rejects invalid HTTP status codes", () => {
    expect(
      getGmailErrorStatus({
        code: 999,
      }),
    ).toBeNull();
  });

  it("handles non-object errors safely", () => {
    expect(
      getGmailErrorStatus(null),
    ).toBeNull();

    expect(
      getGmailErrorStatus("failure"),
    ).toBeNull();
  });

  it("recognizes revoked OAuth refresh tokens", () => {
    const error = normalizeGmailSyncError({
      response: {
        status: 400,

        data: {
          error: "invalid_grant",

          error_description:
            "Token has been expired or revoked.",
        },
      },
    });

    expect(error.code)
      .toBe("AUTHORIZATION_FAILED");

    expect(error.retryable)
      .toBe(false);
  });

  it("recognizes unauthorized Gmail requests", () => {
    const error = normalizeGmailSyncError({
      response: {
        status: 401,
      },
    });

    expect(error.code)
      .toBe("AUTHORIZATION_FAILED");

    expect(error.retryable)
      .toBe(false);
  });

  it("recognizes insufficient Gmail permissions", () => {
    const error = normalizeGmailSyncError({
      response: {
        status: 403,

        data: {
          error: {
            errors: [
              {
                reason: "insufficientPermissions",
              },
            ],
          },
        },
      },
    });

    expect(error.code)
      .toBe("AUTHORIZATION_FAILED");
  });

  it("recognizes HTTP 429 rate limits", () => {
    const error = normalizeGmailSyncError({
      response: {
        status: 429,
      },
    });

    expect(error.code)
      .toBe("GMAIL_RATE_LIMITED");

    expect(error.retryable)
      .toBe(true);
  });

  it("recognizes HTTP 403 user rate limits", () => {
    const error = normalizeGmailSyncError({
      response: {
        status: 403,

        data: {
          error: {
            errors: [
              {
                reason: "userRateLimitExceeded",
              },
            ],
          },
        },
      },
    });

    expect(error.code)
      .toBe("GMAIL_RATE_LIMITED");

    expect(error.retryable)
      .toBe(true);
  });

  it("recognizes temporary server failures", () => {
    const error = normalizeGmailSyncError({
      response: {
        status: 503,
      },
    });

    expect(error.code)
      .toBe("GMAIL_REQUEST_FAILED");

    expect(error.retryable)
      .toBe(true);
  });

  it("does not misclassify unknown forbidden responses", () => {
    const error = normalizeGmailSyncError({
      response: {
        status: 403,
      },
    });

    expect(error.code)
      .toBe("SYNC_FAILED");
  });

  it("does not expose sensitive Google error descriptions", () => {
    const error = normalizeGmailSyncError({
      response: {
        status: 400,

        data: {
          error: "invalid_grant",

          error_description:
            "Synthetic sensitive credential information.",
        },
      },
    });

    expect(error.message)
      .not.toContain(
        "Synthetic sensitive credential information.",
      );
  });
});

describe("Gmail history cursor validation", () => {
  it.each([
    "1",
    "100500",
    "18446744073709551615",
  ])("accepts valid cursor %s", (cursor) => {
    expect(
      isValidSyncHistoryId(cursor),
    ).toBe(true);
  });

  it.each([
    null,
    undefined,
    "0",
    "000",
    "invalid",
  ])("rejects invalid cursor %s", (cursor) => {
    expect(
      isValidSyncHistoryId(cursor),
    ).toBe(false);
  });
});