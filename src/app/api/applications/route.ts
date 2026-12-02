import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { getCurrentUser } from "@/server/auth/session";

import {
  createApplication,
  listApplications,
} from "@/server/services/application.service";

export async function GET() {
  const user = await getCurrentUser();

  if (!user?.id) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 },
    );
  }

  try {
    const applications = await listApplications(user.id);

    return NextResponse.json({
      data: applications,
      total: applications.length,
    });
  } catch (error) {
    console.error("Failed to retrieve applications", error);

    return NextResponse.json(
      { error: "Unable to retrieve applications" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user?.id) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 },
    );
  }

  let input: unknown;

  try {
    input = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400 },
    );
  }

  try {
    const application = await createApplication(
      user.id,
      input,
    );

    return NextResponse.json(
      { data: application },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error: "Validation failed",
          issues: error.issues,
        },
        { status: 400 },
      );
    }

    console.error("Failed to create application", error);

    return NextResponse.json(
      { error: "Unable to create application" },
      { status: 500 },
    );
  }
}