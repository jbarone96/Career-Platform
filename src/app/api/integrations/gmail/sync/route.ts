import { NextResponse } from "next/server";
import { z } from "zod";

import { env } from "@/config/env";
import { getCurrentUser } from "@/server/auth/session";
import { prisma } from "@/server/db/client";

import {
  previewGmailSync,
} from "@/server/integrations/gmail/gmail.sync";

const syncSchema = z.object({
  integrationId: z.string().min(1),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user?.id) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 },
    );
  }

  if (
    request.headers.get("origin") !==
    new URL(env.NEXT_PUBLIC_APP_URL).origin
  ) {
    return NextResponse.json(
      { error: "Invalid request origin" },
      { status: 403 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = syncSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid synchronization request" },
      { status: 400 },
    );
  }

  const integration = await prisma.emailIntegration.findFirst({
    where: {
      id: parsed.data.integrationId,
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
    const result = await previewGmailSync(
      user.id,
      integration.id,
    );

    return NextResponse.json({
      success: true,
      mode: "preview",
      ...result,
    });
  } catch (error) {
    console.error(
      "Gmail synchronization failed:",
      error instanceof Error
        ? error.name
        : "Unknown error",
    );

    return NextResponse.json(
      { error: "Unable to synchronize Gmail" },
      { status: 500 },
    );
  }
}