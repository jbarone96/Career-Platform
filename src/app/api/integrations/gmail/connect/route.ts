import { NextResponse } from "next/server";
import { cookies } from "next/headers";

import { getCurrentUser } from "@/server/auth/session";
import { env } from "@/config/env";

import {
  generateOAuthState,
  GMAIL_STATE_COOKIE,
} from "@/server/security/oauth-state";

import {
  generateGmailAuthorizationUrl,
} from "@/server/integrations/gmail/gmail.auth";

export async function GET() {
  const user = await getCurrentUser();

  if (!user?.id) {
    return NextResponse.redirect(
      new URL("/login", env.NEXT_PUBLIC_APP_URL),
    );
  }

  const state = generateOAuthState();
  const cookieStore = await cookies();

  cookieStore.set(
    GMAIL_STATE_COOKIE,
    `${user.id}:${state}`,
    {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 600,
      path: "/api/integrations/gmail",
    },
  );

  const authorizationUrl =
    generateGmailAuthorizationUrl(state);

  return NextResponse.redirect(authorizationUrl);
}