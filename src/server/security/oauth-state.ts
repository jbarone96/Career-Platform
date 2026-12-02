import "server-only";

import {
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

export const GMAIL_STATE_COOKIE = "gmail_oauth_state";

export function generateOAuthState(): string {
  return randomBytes(32).toString("hex");
}

export function validateOAuthState(
  expected: string | undefined,
  received: string | null,
): boolean {
  if (!expected || !received) {
    return false;
  }

  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(received);

  if (expectedBuffer.length !== receivedBuffer.length) {
    return false;
  }

  return timingSafeEqual(
    expectedBuffer,
    receivedBuffer,
  );
}