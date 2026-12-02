import { NextResponse } from "next/server";
import { cookies } from "next/headers";

import { getCurrentUser } from "@/server/auth/session";
import { env } from "@/config/env";

import {
  GMAIL_STATE_COOKIE,
  validateOAuthState,
} from "@/server/security/oauth-state";

import {
  connectGmailAccount,
} from "@/server/integrations/gmail/gmail.auth";

function redirectToSettings(result: string) {
  const url = new URL(
    "/settings/integrations",
    env.NEXT_PUBLIC_APP_URL,
  );

  url.searchParams.set("gmail", result);

  return NextResponse.redirect(url);
}

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user?.id) {
    return NextResponse.redirect(
      new URL("/login", env.NEXT_PUBLIC_APP_URL),
    );
  }

  const url = new URL(request.url);

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  const cookieStore = await cookies();

  const storedState =
    cookieStore.get(GMAIL_STATE_COOKIE)?.value;

  cookieStore.set(GMAIL_STATE_COOKIE, "", {
    maxAge: 0,
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/integrations/gmail",
  });

  const expectedState = state
    ? `${user.id}:${state}`
    : null;

  if (!validateOAuthState(storedState, expectedState)) {
    return redirectToSettings("invalid_state");
  }

  if (error) {
    return redirectToSettings("denied");
  }

  if (!code) {
    return redirectToSettings("missing_code");
  }

  try {
    await connectGmailAccount(user.id, code);

    return redirectToSettings("connected");
  } catch (error) {
    console.error(
      "Gmail connection failed:",
      error instanceof Error
        ? error.name
        : "Unknown error",
    );

    return redirectToSettings("error");
  }
}