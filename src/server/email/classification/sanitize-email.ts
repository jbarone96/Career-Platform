import type { ParsedGmailMessage } from
  "@/server/integrations/gmail/gmail.types";

export function removeQuotedHistory(
  text: string,
): string {
  const lines = text.split(/\r?\n/);
  const result: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    const lookahead = lines
      .slice(i, i + 4)
      .join(" ")
      .trim();

    if (
      (
        /^On .+? wrote:/i.test(lookahead) &&
        /^On\s/i.test(trimmed)
      ) ||
      /^-{2,}\s*(Original Message|Forwarded message)\s*-{2,}$/i.test(trimmed) ||
      /^Begin forwarded message:/i.test(trimmed) ||
      (
        /^From:\s/i.test(trimmed) &&
        /^\s*(Sent|Date|To|Subject):/im.test(
          lines.slice(i + 1, i + 5).join("\n"),
        )
      )
    ) {
      break;
    }

    if (!trimmed.startsWith(">")) {
      result.push(line);
    }
  }

  return result.join("\n").trim();
}

export function sanitizeEmail(
  message: ParsedGmailMessage,
): ParsedGmailMessage {
  const body = removeQuotedHistory(
    message.body || message.snippet,
  );

  return {
    ...message,
    body,
    snippet: body.slice(0, 1000),
  };
}