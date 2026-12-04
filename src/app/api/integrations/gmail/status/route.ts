import { NextResponse } from "next/server";

import {
  getCurrentUser,
} from "@/server/auth/session";

import {
  getGmailIntegrationStatus,
} from "@/server/integrations/gmail/gmail.status";

const responseHeaders = {
  "Cache-Control":
    "private, no-store, max-age=0",
};

export async function GET() {
  const user = await getCurrentUser();

  if (!user?.id) {
    return NextResponse.json(
      {
        error: "Unauthorized",
      },
      {
        status: 401,
        headers: responseHeaders,
      },
    );
  }

  try {
    const status =
      await getGmailIntegrationStatus(
        user.id,
      );

    return NextResponse.json(
      status,
      {
        headers: responseHeaders,
      },
    );
  } catch (error) {
    console.error(
      "Gmail status retrieval failed:",
      error instanceof Error
        ? error.name
        : "Unknown error",
    );

    return NextResponse.json(
      {
        error:
          "Unable to retrieve Gmail synchronization status.",
      },
      {
        status: 500,
        headers: responseHeaders,
      },
    );
  }
}