import { NextResponse } from "next/server";
import { z } from "zod";

import { env } from "@/config/env";
import { prisma } from "@/server/db/client";
import { getCurrentUser } from "@/server/auth/session";

const preferencesSchema = z
  .object({
    integrationId: z.string().min(1).max(256),
    autoSyncEnabled: z.boolean(),
  })
  .strict();

export async function PATCH(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      {
        success: false,
        error: "Unauthorized.",
      },
      { status: 401 },
    );
  }

  const expectedOrigin = new URL(
    env.NEXT_PUBLIC_APP_URL,
  ).origin;

  if (
    request.headers.get("origin") !==
    expectedOrigin
  ) {
    return NextResponse.json(
      {
        success: false,
        error: "Invalid request origin.",
      },
      { status: 403 },
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Invalid request body.",
      },
      { status: 400 },
    );
  }

  const parsed =
    preferencesSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: "Invalid synchronization preferences.",
      },
      { status: 400 },
    );
  }

  const {
    integrationId,
    autoSyncEnabled,
  } = parsed.data;

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`
          SELECT pg_advisory_xact_lock(
            hashtext(${user.id})
          )::text
        `;

        await tx.$queryRaw`
          SELECT id
          FROM email_integrations
          WHERE id = ${integrationId}
            AND "userId" = ${user.id}
          FOR UPDATE
        `;

        const integration =
          await tx.emailIntegration.findFirst({
            where: {
              id: integrationId,
              userId: user.id,
              provider: "GMAIL",
            },

            select: {
              id: true,
              status: true,
              autoSyncEnabled: true,
              encryptedRefreshToken: true,
              nextSyncAt: true,
              syncLeaseId: true,
              syncLeaseExpiresAt: true,
              consecutiveSyncFailures: true,
            },
          });

        if (!integration) {
          return {
            type: "NOT_FOUND",
          } as const;
        }

        if (
          integration.status !== "ACTIVE" ||
          !integration.encryptedRefreshToken
        ) {
          return {
            type: "INACTIVE",
          } as const;
        }

        const now = new Date();

        // Repeating an identical preference
        // request must not reset retry backoff.
        if (
          integration.autoSyncEnabled ===
          autoSyncEnabled
        ) {
          return {
            type: "UPDATED",

            integration: {
              id: integration.id,
              autoSyncEnabled:
                integration.autoSyncEnabled,
              nextSyncAt:
                integration.nextSyncAt,
            },
          } as const;
        }

        if (!autoSyncEnabled) {
          const backgroundRuns =
            await tx.emailSyncRun.findMany({
              where: {
                userId: user.id,
                integrationId,
                status: "RUNNING",

                trigger: {
                  in: [
                    "SCHEDULED",
                    "RETRY",
                    "WEBHOOK",
                  ],
                },
              },

              select: {
                id: true,
                leaseId: true,
                startedAt: true,
              },
            });

          for (const run of backgroundRuns) {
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
                  "AUTO_SYNC_DISABLED",

                errorMessage:
                  "Automatic synchronization was disabled by the user.",
              },
            });
          }

          const ownsBackgroundLease =
            integration.syncLeaseId !== null &&
            backgroundRuns.some(
              (run) =>
                run.leaseId ===
                integration.syncLeaseId,
            );

          const updated =
            await tx.emailIntegration.update({
              where: {
                id: integration.id,
              },

              data: {
                autoSyncEnabled: false,
                nextSyncAt: null,

                ...(ownsBackgroundLease
                  ? {
                      syncLeaseId: null,
                      syncLeaseExpiresAt: null,
                    }
                  : {}),
              },

              select: {
                id: true,
                autoSyncEnabled: true,
                nextSyncAt: true,
              },
            });

          return {
            type: "UPDATED",
            integration: updated,
          } as const;
        }

        // Preserve an existing future retry
        // schedule instead of bypassing backoff.
        const nextSyncAt =
          integration.nextSyncAt &&
          integration.nextSyncAt > now
            ? integration.nextSyncAt
            : now;

        const updated =
          await tx.emailIntegration.update({
            where: {
              id: integration.id,
            },

            data: {
              autoSyncEnabled: true,
              nextSyncAt,
            },

            select: {
              id: true,
              autoSyncEnabled: true,
              nextSyncAt: true,
            },
          });

        return {
          type: "UPDATED",
          integration: updated,
        } as const;
      },
      {
        maxWait: 5000,
        timeout: 15000,
      },
    );

    if (result.type === "NOT_FOUND") {
      return NextResponse.json(
        {
          success: false,
          error: "Gmail integration not found.",
        },
        { status: 404 },
      );
    }

    if (result.type === "INACTIVE") {
      return NextResponse.json(
        {
          success: false,
          error:
            "Reconnect Gmail before changing synchronization preferences.",
        },
        { status: 409 },
      );
    }

    return NextResponse.json({
      success: true,

      integration: {
        ...result.integration,

        nextSyncAt:
          result.integration.nextSyncAt
            ?.toISOString() ?? null,
      },

      message: autoSyncEnabled
        ? "Automatic synchronization enabled."
        : "Automatic synchronization disabled.",
    });
  } catch (error) {
    console.error(
      "Gmail preference update failed:",
      error instanceof Error
        ? error.name
        : "Unknown error",
    );

    return NextResponse.json(
      {
        success: false,
        error:
          "Unable to update synchronization preferences.",
      },
      { status: 500 },
    );
  }
}