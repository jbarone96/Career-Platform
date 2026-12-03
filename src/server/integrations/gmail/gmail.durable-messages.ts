import "server-only";

import type { gmail_v1 } from "googleapis";

import {
  isExcludedGmailMessage,
  isPotentialJobEmail,
} from "./gmail.message-filter";

import {
  GmailSyncError,
  getGmailErrorStatus,
  normalizeGmailSyncError,
} from "./gmail.sync.errors";

import type {
  GmailExecutionBudget,
} from "./gmail.execution";

interface RetrieveMessageInput {
  gmail: gmail_v1.Gmail;
  messageId: string;
  budget: GmailExecutionBudget;
}

export type GmailMetadataInspection =
  | {
      type: "READY";
      receivedAt: Date;
    }
  | {
      type: "IGNORED";
      reason:
        | "EXCLUDED"
        | "UNRELATED"
        | "UNAVAILABLE";
    };

export type GmailFullMessageResult =
  | {
      type: "MESSAGE";
      message: gmail_v1.Schema$Message;
    }
  | {
      type: "IGNORED";
      reason:
        | "EXCLUDED"
        | "UNAVAILABLE";
    };

function assertRequestBudget(
  budget: GmailExecutionBudget,
) {
  if (!budget.canStartRequest()) {
    throw new GmailSyncError(
      "GMAIL_REQUEST_FAILED",
      "Insufficient execution budget for another Gmail request.",
      true,
    );
  }
}

export function parseGmailInternalDate(
  value: string | null | undefined,
): Date {
  if (
    typeof value !== "string" ||
    !/^\d+$/.test(value)
  ) {
    throw new GmailSyncError(
      "MESSAGE_PROCESSING_FAILED",
      "Gmail returned an invalid message timestamp.",
      true,
    );
  }

  const milliseconds = Number(value);

  if (
    !Number.isSafeInteger(milliseconds) ||
    milliseconds <= 0
  ) {
    throw new GmailSyncError(
      "MESSAGE_PROCESSING_FAILED",
      "Gmail returned an invalid message timestamp.",
      true,
    );
  }

  const date = new Date(milliseconds);

  if (
    !Number.isFinite(date.getTime())
  ) {
    throw new GmailSyncError(
      "MESSAGE_PROCESSING_FAILED",
      "Gmail returned an unsupported message timestamp.",
      true,
    );
  }

  return date;
}

function validateMessageIdentity(
  message: gmail_v1.Schema$Message,
  expectedId: string,
) {
  if (message.id !== expectedId) {
    throw new GmailSyncError(
      "GMAIL_REQUEST_FAILED",
      "Gmail returned an unexpected message identifier.",
      true,
    );
  }
}

export async function inspectDurableGmailMessage(
  input: RetrieveMessageInput,
): Promise<GmailMetadataInspection> {
  assertRequestBudget(
    input.budget,
  );

  try {
    const { data } =
      await input.gmail.users.messages.get(
        {
          userId: "me",

          id: input.messageId,

          format: "metadata",

          metadataHeaders: [
            "Subject",
            "From",
          ],
        },
        {
          timeout:
            input.budget.requestTimeoutMs(),
          retry: false,
        },
      );

    validateMessageIdentity(
      data,
      input.messageId,
    );

    if (
      isExcludedGmailMessage(data)
    ) {
      return {
        type: "IGNORED",
        reason: "EXCLUDED",
      };
    }

    if (
      !isPotentialJobEmail(data)
    ) {
      return {
        type: "IGNORED",
        reason: "UNRELATED",
      };
    }

    return {
      type: "READY",

      receivedAt:
        parseGmailInternalDate(
          data.internalDate,
        ),
    };
  } catch (error) {
    if (
      getGmailErrorStatus(error) === 404
    ) {
      return {
        type: "IGNORED",
        reason: "UNAVAILABLE",
      };
    }

    throw normalizeGmailSyncError(error);
  }
}

export async function retrieveDurableGmailMessage(
  input: RetrieveMessageInput,
): Promise<GmailFullMessageResult> {
  assertRequestBudget(
    input.budget,
  );

  try {
    const { data } =
      await input.gmail.users.messages.get(
        {
          userId: "me",

          id: input.messageId,

          format: "full",
        },
        {
          timeout:
            input.budget.requestTimeoutMs(),
          retry: false,
        },
      );

    validateMessageIdentity(
      data,
      input.messageId,
    );

    // Labels may have changed since the
    // original metadata inspection.
    if (
      isExcludedGmailMessage(data)
    ) {
      return {
        type: "IGNORED",
        reason: "EXCLUDED",
      };
    }

    parseGmailInternalDate(
      data.internalDate,
    );

    return {
      type: "MESSAGE",
      message: data,
    };
  } catch (error) {
    if (
      getGmailErrorStatus(error) === 404
    ) {
      return {
        type: "IGNORED",
        reason: "UNAVAILABLE",
      };
    }

    throw normalizeGmailSyncError(error);
  }
}