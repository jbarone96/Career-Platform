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

import {
  GmailSyncError,
  normalizeGmailSyncError,
} from "./gmail.sync.errors";

import type {
  GmailSyncLease,
} from "./gmail.sync.types";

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
    throw new Error(
      "Google did not return an access token",
    );
  }

  oauth.setCredentials(tokens);

  const gmail = createGmailClient(oauth);

  const { data: profile } =
    await gmail.users.getProfile({
      userId: "me",
    });

  if (!profile.emailAddress) {
    throw new Error(
      "Unable to identify Gmail account",
    );
  }

  const email =
    profile.emailAddress.toLowerCase();

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT pg_advisory_xact_lock(
        hashtext(${userId})
      )::text
    `;

    const existing =
      await tx.emailIntegration.findUnique({
        where: {
          userId_provider_providerAccountId: {
            userId,
            provider: "GMAIL",
            providerAccountId: email,
          },
        },
      });

    const encryptedRefreshToken =
      tokens.refresh_token
        ? encrypt(tokens.refresh_token)
        : existing?.encryptedRefreshToken;

    if (!encryptedRefreshToken) {
      throw new Error(
        "Google did not return a refresh token",
      );
    }

    const credentials = {
      email,
      status: "ACTIVE" as const,

      encryptedAccessToken:
        encrypt(tokens.access_token!),

      encryptedRefreshToken,

      tokenExpiresAt: tokens.expiry_date
        ? new Date(tokens.expiry_date)
        : null,

      scopes: tokens.scope
        ? tokens.scope.split(" ")
        : [...GMAIL_SCOPES],

      lastError: null,

      consecutiveSyncFailures: 0,

      nextSyncAt: new Date(),

      syncLeaseId: null,
      syncLeaseExpiresAt: null,
    };

    const integration =
      await tx.emailIntegration.upsert({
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

    await tx.emailSyncRun.updateMany({
      where: {
        userId,
        integrationId: integration.id,
        status: "RUNNING",
      },

      data: {
        status: "FAILED",
        completedAt: new Date(),
        errorCode: "ACCOUNT_RECONNECTED",
        errorMessage:
          "Gmail account was reconnected during synchronization.",
      },
    });

    return integration;
  });
}

export async function getAuthorizedGmailClient(
  userId: string,
  integrationId: string,
  lease?: GmailSyncLease,
) {
  if (
    lease &&
    (
      lease.userId !== userId ||
      lease.integrationId !== integrationId
    )
  ) {
    throw new GmailSyncError(
      "LEASE_LOST",
      "Invalid synchronization ownership.",
    );
  }

  const integration =
    await prisma.emailIntegration.findFirst({
      where: {
        id: integrationId,
        userId,
        provider: "GMAIL",
        status: "ACTIVE",

        ...(lease
          ? {
              syncLeaseId: lease.leaseId,

              syncLeaseExpiresAt: {
                gt: new Date(),
              },

              ...(lease.trigger !== "MANUAL"
                ? { autoSyncEnabled: true }
                : {}),
            }
          : {}),
      },
    });

  if (!integration) {
    throw new GmailSyncError(
      lease
        ? "LEASE_LOST"
        : "INTEGRATION_NOT_FOUND",

      lease
        ? "Synchronization ownership changed."
        : "Gmail integration was not found.",
    );
  }

  if (!integration.encryptedRefreshToken) {
    throw new GmailSyncError(
      "AUTHORIZATION_FAILED",
      "Gmail authorization is missing. Reconnect your account.",
    );
  }

  const oauth = createGmailOAuthClient();

  try {
    oauth.setCredentials({
      access_token:
        integration.encryptedAccessToken
          ? decrypt(
              integration.encryptedAccessToken,
            )
          : undefined,

      refresh_token: decrypt(
        integration.encryptedRefreshToken,
      ),

      expiry_date:
        integration.tokenExpiresAt?.getTime(),
    });
  } catch {
    throw new GmailSyncError(
      "AUTHORIZATION_FAILED",
      "Stored Gmail credentials could not be read. Reconnect your account.",
    );
  }

  let token: string | null | undefined;

  try {
    const result = await oauth.getAccessToken();

    token = result.token;
  } catch (error) {
    throw normalizeGmailSyncError(error);
  }

  if (!token) {
    throw new GmailSyncError(
      "AUTHORIZATION_FAILED",
      "Unable to authorize Gmail client. Reconnect your account.",
    );
  }

  const credentials = oauth.credentials;

  const updated =
    await prisma.emailIntegration.updateMany({
      where: {
        id: integrationId,
        userId,
        provider: "GMAIL",
        status: "ACTIVE",

        encryptedRefreshToken:
          integration.encryptedRefreshToken,

        encryptedAccessToken:
          integration.encryptedAccessToken,

        ...(lease
          ? {
              syncLeaseId: lease.leaseId,

              syncLeaseExpiresAt: {
                gt: new Date(),
              },

              ...(lease.trigger !== "MANUAL"
                ? { autoSyncEnabled: true }
                : {}),
            }
          : {}),
      },

      data: {
        encryptedAccessToken:
          encrypt(token),

        encryptedRefreshToken:
          credentials.refresh_token
            ? encrypt(
                credentials.refresh_token,
              )
            : integration.encryptedRefreshToken,

        tokenExpiresAt:
          credentials.expiry_date
            ? new Date(credentials.expiry_date)
            : null,
      },
    });

  if (updated.count !== 1) {
    throw new GmailSyncError(
      "LEASE_LOST",
      "Gmail credentials changed during authorization.",
      true,
    );
  }

  return {
    gmail: createGmailClient(oauth),
    integration,
  };
}