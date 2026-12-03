import { NextResponse } from "next/server";

import { z } from "zod";

import { env } from "@/config/env";

import { prisma } from "@/server/db/client";

import {
  getCurrentUser,
} from "@/server/auth/session";

import {
  syncGmail,
} from "@/server/integrations/gmail/gmail.sync";

import {
  GmailSyncError,
} from "@/server/integrations/gmail/gmail.sync.errors";

const syncRequestSchema = z.object({
  integrationId: z.string().min(1),

  forceFull: z.boolean().optional().default(false),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 },
    );
  }

  const origin = request.headers.get("origin");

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
    syncRequestSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid synchronization request" },
      { status: 400 },
    );
  }

  const {
    integrationId,
    forceFull,
  } = parsed.data;

  const integration =
    await prisma.emailIntegration.findFirst({
      where: {
        id: integrationId,
        userId: user.id,
        provider: "GMAIL",
        status: "ACTIVE",
      },
      select: {
        id: true,
      },
    });

  if (!integration) {
    return NextResponse.json(
      { error: "Gmail integration not found" },
      { status: 404 },
    );
  }

  try {
    const result = await syncGmail(
      user.id,
      integrationId,
      {
        trigger: "MANUAL",
        forceFull,
      },
    );

    const {
      mode: syncMode,
      ...summary
    } = result;

    return NextResponse.json({
      success: true,

      // Preserve compatibility with our
      // existing Gmail integration card.
      mode: "import",

      syncMode,

      ...summary,
    });
  } catch (error) {
    if (error instanceof GmailSyncError) {
      let status = 500;

      switch (error.code) {
        case "INTEGRATION_NOT_FOUND":
          status = 404;
          break;

        case "INTEGRATION_INACTIVE":
        case "AUTO_SYNC_DISABLED":
        case "SYNC_IN_PROGRESS":
        case "LEASE_LOST":
          status = 409;
          break;

        case "AUTHORIZATION_FAILED":
          status = 403;
          break;

        case "GMAIL_RATE_LIMITED":
          status = 429;
          break;

        case "GMAIL_REQUEST_FAILED":
          status = 503;
          break;
      }

      return NextResponse.json(
        {
          success: false,
          error: error.message,
          code: error.code,
          retryable: error.retryable,
        },
        { status },
      );
    }

    console.error(
      "Gmail synchronization failed:",
      error instanceof Error
        ? error.name
        : "Unknown error",
    );

    return NextResponse.json(
      {
        success: false,
        error: "Gmail synchronization failed",
      },
      { status: 500 },
    );
  }
}