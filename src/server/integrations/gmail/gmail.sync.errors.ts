export type GmailSyncErrorCode =
  | "INTEGRATION_NOT_FOUND"
  | "INTEGRATION_INACTIVE"
  | "AUTO_SYNC_DISABLED"
  | "SYNC_IN_PROGRESS"
  | "SYNC_NOT_DUE"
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

function asRecord(
  value: unknown,
): Record<string, unknown> | null {
  if (
    typeof value !== "object" ||
    value === null
  ) {
    return null;
  }

  return value as Record<string, unknown>;
}

export function getGmailErrorStatus(
  error: unknown,
): number | null {
  const candidate = asRecord(error);

  if (!candidate) {
    return null;
  }

  const response = asRecord(candidate.response);

  const values = [
    response?.status,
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

function getGoogleErrorReasons(
  error: unknown,
): Set<string> {
  const reasons = new Set<string>();

  const candidate = asRecord(error);
  const response = asRecord(candidate?.response);
  const data = asRecord(response?.data);
  const googleError = asRecord(data?.error);

  function add(value: unknown) {
    if (typeof value === "string") {
      reasons.add(value.toLowerCase());
    }
  }

  add(candidate?.code);
  add(candidate?.reason);
  add(data?.error);
  add(googleError?.status);

  const collections = [
    candidate?.errors,
    googleError?.errors,
    googleError?.details,
  ];

  for (const collection of collections) {
    if (!Array.isArray(collection)) {
      continue;
    }

    for (const item of collection) {
      const entry = asRecord(item);

      add(entry?.reason);
    }
  }

  return reasons;
}

export function isValidSyncHistoryId(
  value: unknown,
): value is string {
  return (
    typeof value === "string" &&
    /^[1-9]\d*$/.test(value)
  );
}

export function normalizeGmailSyncError(
  error: unknown,
): GmailSyncError {
  if (error instanceof GmailSyncError) {
    return error;
  }

  const status = getGmailErrorStatus(error);
  const reasons = getGoogleErrorReasons(error);

  const rateLimitReasons = [
    "ratelimitexceeded",
    "userratelimitexceeded",
    "dailylimitexceeded",
    "quotaexceeded",
    "resource_exhausted",
    "rate_limit_exceeded",
  ];

  if (
    status === 429 ||
    rateLimitReasons.some(
      (reason) => reasons.has(reason),
    )
  ) {
    return new GmailSyncError(
      "GMAIL_RATE_LIMITED",
      "Gmail temporarily rate-limited synchronization.",
      true,
    );
  }

  const authorizationReasons = [
    "invalid_grant",
    "invalid_token",
    "unauthenticated",
    "autherror",
    "insufficientpermissions",
    "access_token_scope_insufficient",
    "insufficient_scope",
  ];

  if (
    status === 401 ||
    authorizationReasons.some(
      (reason) => reasons.has(reason),
    )
  ) {
    return new GmailSyncError(
      "AUTHORIZATION_FAILED",
      "Gmail authorization failed. Reconnect your account.",
    );
  }

  if (
    status === 408 ||
    (status !== null && status >= 500)
  ) {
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