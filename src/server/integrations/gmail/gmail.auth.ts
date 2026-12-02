import "server-only";

import { prisma } from "@/server/db/client";

import {
  createGmailOAuthClient,
  createGmailClient,
} from "./gmail.client";

import { GMAIL_SCOPES } from "./gmail.constants";

import {
  encrypt,
  decrypt,
} from "@/server/security/encryption";

export function generateGmailAuthorizationUrl(
  state: string,
): string {
  const oauth = createGmailOAuthClient();

  return oauth.generateAuthUrl({
    access_type: "offline",
    prompt: "consent select_account",
    scope: [...GMAIL_SCOPES],
    state,
  });
}

export async function connectGmailAccount(
  userId: string,
  code: string,
) {
  const oauth = createGmailOAuthClient();

  const { tokens } = await oauth.getToken(code);

  if (!tokens.access_token) {
    throw new Error("Google did not return an access token");
  }

  oauth.setCredentials(tokens);

  const gmail = createGmailClient(oauth);

  const { data: profile } =
    await gmail.users.getProfile({
      userId: "me",
    });

  if (!profile.emailAddress) {
    throw new Error("Unable to identify Gmail account");
  }

  const email = profile.emailAddress.toLowerCase();

  const existing = await prisma.emailIntegration.findUnique({
    where: {
      userId_provider_providerAccountId: {
        userId,
        provider: "GMAIL",
        providerAccountId: email,
      },
    },
  });

  const encryptedRefreshToken = tokens.refresh_token
    ? encrypt(tokens.refresh_token)
    : existing?.encryptedRefreshToken;

  if (!encryptedRefreshToken) {
    throw new Error("Google did not return a refresh token");
  }

  const credentials = {
    email,
    status: "ACTIVE" as const,

    encryptedAccessToken: encrypt(tokens.access_token),
    encryptedRefreshToken,

    tokenExpiresAt: tokens.expiry_date
      ? new Date(tokens.expiry_date)
      : null,

    scopes: tokens.scope
      ? tokens.scope.split(" ")
      : [...GMAIL_SCOPES],

    lastError: null,
  };

  return prisma.emailIntegration.upsert({
    where: {
      userId_provider_providerAccountId: {
        userId,
        provider: "GMAIL",
        providerAccountId: email,
      },
    },
    create: {
      userId,
      provider: "GMAIL",
      providerAccountId: email,
      ...credentials,
    },
    update: credentials,
  });
}

export async function getAuthorizedGmailClient(
  userId: string,
  integrationId: string,
) {
  const integration = await prisma.emailIntegration.findFirst({
    where: {
      id: integrationId,
      userId,
      provider: "GMAIL",
      status: "ACTIVE",
    },
  });

  if (!integration?.encryptedRefreshToken) {
    throw new Error("Gmail account is not connected");
  }

  const oauth = createGmailOAuthClient();

  oauth.setCredentials({
    access_token: integration.encryptedAccessToken
      ? decrypt(integration.encryptedAccessToken)
      : undefined,

    refresh_token: decrypt(
      integration.encryptedRefreshToken,
    ),

    expiry_date:
      integration.tokenExpiresAt?.getTime(),
  });

  const { token } = await oauth.getAccessToken();

  if (!token) {
    throw new Error("Unable to authorize Gmail client");
  }

  const credentials = oauth.credentials;

  await prisma.emailIntegration.update({
    where: {
      userId_id: {
        userId,
        id: integrationId,
      },
    },
    data: {
      encryptedAccessToken: encrypt(token),

      encryptedRefreshToken: credentials.refresh_token
        ? encrypt(credentials.refresh_token)
        : integration.encryptedRefreshToken,

      tokenExpiresAt: credentials.expiry_date
        ? new Date(credentials.expiry_date)
        : null,
    },
  });

  return {
    gmail: createGmailClient(oauth),
    integration,
  };
}