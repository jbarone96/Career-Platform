export type GmailSyncErrorCode =
  | "INTEGRATION_NOT_FOUND"
  | "INTEGRATION_INACTIVE"
  | "AUTO_SYNC_DISABLED"
  | "SYNC_IN_PROGRESS"
  | "LEASE_LOST"
  | "AUTHORIZATION_FAILED"
  | "HISTORY_EXPIRED"
  | "INVALID_HISTORY_CURSOR"
  | "GMAIL_RATE_LIMITED"
  | "GMAIL_REQUEST_FAILED"
  | "MESSAGE_PROCESSING_FAILED"
  | "SYNC_FAILED";

export class GmailSyncError extends Error {
  public readonly code: GmailSyncErrorCode;
  public readonly retryable: boolean;

  constructor(
    code: GmailSyncErrorCode,
    message: string,
    retryable = false,
  ) {
    super(message);

    this.name = "GmailSyncError";
    this.code = code;
    this.retryable = retryable;
  }
}

export function getGmailErrorStatus(
  error: unknown,
): number | null {
  if (
    typeof error !== "object" ||
    error === null
  ) {
    return null;
  }

  const candidate = error as {
    code?: unknown;
    status?: unknown;
    response?: {
      status?: unknown;
    };
  };

  const values = [
    candidate.response?.status,
    candidate.status,
    candidate.code,
  ];

  for (const value of values) {
    if (
      typeof value === "number" &&
      Number.isInteger(value) &&
      value >= 100 &&
      value <= 599
    ) {
      return value;
    }

    if (
      typeof value === "string" &&
      /^\d{3}$/.test(value)
    ) {
      const status = Number(value);

      if (status >= 100 && status <= 599) {
        return status;
      }
    }
  }

  return null;
}

export function normalizeGmailSyncError(
  error: unknown,
): GmailSyncError {
  if (error instanceof GmailSyncError) {
    return error;
  }

  const status = getGmailErrorStatus(error);

  if (status === 401) {
    return new GmailSyncError(
      "AUTHORIZATION_FAILED",
      "Gmail authorization failed. Reconnect your account.",
    );
  }

  if (status === 429) {
    return new GmailSyncError(
      "GMAIL_RATE_LIMITED",
      "Gmail temporarily rate-limited synchronization.",
      true,
    );
  }

  if (status !== null && status >= 500) {
    return new GmailSyncError(
      "GMAIL_REQUEST_FAILED",
      "Gmail is temporarily unavailable.",
      true,
    );
  }

  return new GmailSyncError(
    "SYNC_FAILED",
    "Gmail synchronization could not be completed.",
    true,
  );
}