import { NextResponse } from "next/server";

import { z } from "zod";

import { env } from "@/config/env";

import { prisma } from "@/server/db/client";

import {
  getCurrentUser,
} from "@/server/auth/session";

const disconnectRequestSchema = z.object({
  integrationId: z.string().min(1),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 },
    );
  }

  const origin =
    request.headers.get("origin");

  if (
    origin !==
    new URL(env.NEXT_PUBLIC_APP_URL).origin
  ) {
    return NextResponse.json(
      { error: "Forbidden" },
      { status: 403 },
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 },
    );
  }

  const parsed =
    disconnectRequestSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid disconnection request" },
      { status: 400 },
    );
  }

  const { integrationId } = parsed.data;

  try {
    const disconnected =
      await prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`
            SELECT pg_advisory_xact_lock(
              hashtext(${user.id})
            )::text
          `;

          const now = new Date();

          const updated =
            await tx.emailIntegration.updateMany({
              where: {
                id: integrationId,
                userId: user.id,
                provider: "GMAIL",
              },

              data: {
                status: "DISCONNECTED",

                encryptedAccessToken: null,
                encryptedRefreshToken: null,
                tokenExpiresAt: null,

                autoSyncEnabled: false,

                syncLeaseId: null,
                syncLeaseExpiresAt: null,

                syncPageToken: null,
                syncWindowStartAt: null,
                syncWindowEndAt: null,
                syncStartHistoryId: null,

                watchExpiresAt: null,
                nextSyncAt: null,

                consecutiveSyncFailures: 0,

                lastError: null,
              },
            });

          if (updated.count !== 1) {
            return false;
          }

          // Preserve unfinished durable batches.
          //
          // Disconnecting invalidates credentials
          // and worker ownership, but must not
          // discard synchronization coverage.
          //
          // Reconnecting the same Gmail account
          // can resume the existing batch.
          //
          // The discovery engine handles expired
          // history cursors and pagination tokens.

          const runningRuns =
            await tx.emailSyncRun.findMany({
              where: {
                userId: user.id,
                integrationId,
                status: "RUNNING",
              },

              select: {
                id: true,
                startedAt: true,
              },
            });

          for (const run of runningRuns) {
            await tx.emailSyncRun.updateMany({
              where: {
                id: run.id,
                userId: user.id,
                integrationId,
                status: "RUNNING",
              },

              data: {
                status: "FAILED",

                completedAt: now,

                durationMs: Math.max(
                  0,
                  now.getTime() -
                    run.startedAt.getTime(),
                ),

                errorCode:
                  "ACCOUNT_DISCONNECTED",

                errorMessage:
                  "Gmail account was disconnected during synchronization.",
              },
            });
          }

          return true;
        },

        {
          maxWait: 5000,
          timeout: 15000,
        },
      );

    if (!disconnected) {
      return NextResponse.json(
        { error: "Gmail integration not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,

      message:
        "Gmail account disconnected",
    });
  } catch (error) {
    console.error(
      "Gmail disconnection failed:",

      error instanceof Error
        ? error.name
        : "Unknown error",
    );

    return NextResponse.json(
      { error: "Unable to disconnect Gmail account" },
      { status: 500 },
    );
  }
}