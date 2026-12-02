import "server-only";

import { google } from "googleapis";

import { env } from "@/config/env";

export function createGmailOAuthClient() {
  const {
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    GOOGLE_REDIRECT_URI,
  } = env;

  if (
    !GOOGLE_CLIENT_ID ||
    !GOOGLE_CLIENT_SECRET ||
    !GOOGLE_REDIRECT_URI
  ) {
    throw new Error(
      "Gmail OAuth configuration is incomplete",
    );
  }

  return new google.auth.OAuth2(
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    GOOGLE_REDIRECT_URI,
  );
}

export function createGmailClient(
  auth: ReturnType<typeof createGmailOAuthClient>,
) {
  return google.gmail({
    version: "v1",
    auth,
  });
}