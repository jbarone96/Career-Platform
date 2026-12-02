import { NextResponse } from "next/server";

import { prisma } from "@/server/db/client";
import { getCurrentUser } from "@/server/auth/session";

export async function GET() {
  const user = await getCurrentUser();

  if (!user?.id) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 },
    );
  }

  const integrations =
    await prisma.emailIntegration.findMany({
      where: {
        userId: user.id,
        provider: "GMAIL",
      },
      select: {
        id: true,
        email: true,
        provider: true,
        status: true,
        lastSyncedAt: true,
        createdAt: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

  return NextResponse.json({
    connected: integrations.some(
      (integration) =>
        integration.status === "ACTIVE",
    ),
    integrations,
  });
}