import "server-only";

import type { gmail_v1 } from "googleapis";

import type { ParsedGmailMessage } from "./gmail.types";

import {
  parseGmailInternalDate,
} from "./gmail.durable-messages";

import {
  GmailSyncError,
} from "./gmail.sync.errors";

function decodeBody(data: string): string {
  return Buffer.from(data, "base64url").toString("utf8");
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|li|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractBody(
  payload: gmail_v1.Schema$MessagePart,
): string {
  const plainText: string[] = [];
  const htmlText: string[] = [];

  function visit(
    part: gmail_v1.Schema$MessagePart,
  ) {
    if (part.filename) {
      return;
    }

    if (part.body?.data) {
      const content = decodeBody(
        part.body.data,
      );

      if (part.mimeType === "text/plain") {
        plainText.push(content);
      }

      if (part.mimeType === "text/html") {
        htmlText.push(stripHtml(content));
      }
    }

    for (const child of part.parts ?? []) {
      visit(child);
    }
  }

  visit(payload);

  return (
    plainText.join("\n").trim() ||
    htmlText.join("\n").trim()
  );
}

export function parseGmailMessage(
  message: gmail_v1.Schema$Message,
): ParsedGmailMessage {
  if (
    typeof message.id !== "string" ||
    message.id.trim().length === 0 ||
    message.id.length > 256
  ) {
    throw new GmailSyncError(
      "MESSAGE_PROCESSING_FAILED",
      "Gmail returned an invalid message identifier.",
      true,
    );
  }

  const receivedAt =
    parseGmailInternalDate(
      message.internalDate,
    );

  const headers =
    message.payload?.headers ?? [];

  function getHeader(name: string): string {
    return (
      headers.find(
        (header) =>
          header.name?.toLowerCase() ===
          name.toLowerCase(),
      )?.value ?? ""
    );
  }

  const from = getHeader("From");

  const senderMatch =
    from.match(/^(.*?)<([^>]+)>$/);

  const senderName = senderMatch
    ? senderMatch[1]
        .replace(/"/g, "")
        .trim()
    : null;

  const senderEmail = senderMatch
    ? senderMatch[2]
        .trim()
        .toLowerCase()
    : from.includes("@")
      ? from.trim().toLowerCase()
      : null;

  return {
    id: message.id,

    threadId:
      message.threadId ?? null,

    subject:
      getHeader("Subject"),

    senderName,
    senderEmail,

    snippet:
      message.snippet ?? "",

    body: message.payload
      ? extractBody(message.payload) ||
        message.snippet ||
        ""
      : message.snippet ?? "",

    receivedAt,
  };
}