"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";

import { requireUser } from "@/server/auth/require-user";

import {
  createApplication,
  updateApplication,
  updateApplicationStatus,
  addApplicationNote,
  archiveApplication,
} from "@/server/services/application.service";

import type { ApplicationActionResult } from "./application.types";

function revalidateApplicationPaths(
  applicationId?: string,
) {
  revalidatePath("/dashboard");
  revalidatePath("/applications");
  revalidatePath("/companies");
  revalidatePath("/analytics");
  revalidatePath("/goals");
  revalidatePath("/interviews");

  if (applicationId) {
    revalidatePath(`/applications/${applicationId}`);
    revalidatePath(
      `/applications/${applicationId}/edit`,
    );
  }
}

function handleApplicationError(
  error: unknown,
  operation: string,
): ApplicationActionResult {
  if (error instanceof ZodError) {
    const errors: Record<string, string[]> = {};

    for (const issue of error.issues) {
      const field = String(issue.path[0] ?? "form");

      (errors[field] ??= []).push(issue.message);
    }

    return {
      success: false,
      message: "Please correct the highlighted fields.",
      errors,
    };
  }

  console.error(
    `Application ${operation} failed`,
    error,
  );

  return {
    success: false,
    message: `Unable to ${operation} application. Please refresh and try again.`,
  };
}

export async function createApplicationAction(
  input: unknown,
): Promise<ApplicationActionResult> {
  const user = await requireUser();

  try {
    const application = await createApplication(
      user.id,
      input,
    );

    revalidateApplicationPaths(application.id);

    return {
      success: true,
      applicationId: application.id,
    };
  } catch (error) {
    return handleApplicationError(error, "create");
  }
}

export async function updateApplicationAction(
  applicationId: string,
  input: unknown,
): Promise<ApplicationActionResult> {
  const user = await requireUser();

  try {
    const application = await updateApplication(
      user.id,
      applicationId,
      input,
    );

    revalidateApplicationPaths(application.id);

    return {
      success: true,
      applicationId: application.id,
    };
  } catch (error) {
    return handleApplicationError(error, "update");
  }
}

export async function updateApplicationStatusAction(
  applicationId: string,
  input: unknown,
): Promise<ApplicationActionResult> {
  const user = await requireUser();

  try {
    const application =
      await updateApplicationStatus(
        user.id,
        applicationId,
        input,
      );

    revalidateApplicationPaths(application.id);

    return {
      success: true,
      applicationId: application.id,
    };
  } catch (error) {
    return handleApplicationError(
      error,
      "update the status of",
    );
  }
}

export async function addApplicationNoteAction(
  applicationId: string,
  input: unknown,
): Promise<ApplicationActionResult> {
  const user = await requireUser();

  try {
    await addApplicationNote(
      user.id,
      applicationId,
      input,
    );

    revalidateApplicationPaths(applicationId);

    return {
      success: true,
      applicationId,
    };
  } catch (error) {
    return handleApplicationError(
      error,
      "add a note to",
    );
  }
}

export async function archiveApplicationAction(
  applicationId: string,
): Promise<ApplicationActionResult> {
  const user = await requireUser();

  try {
    const archived = await archiveApplication(
      user.id,
      applicationId,
    );

    if (!archived) {
      return {
        success: false,
        message:
          "Application not found or already archived.",
      };
    }

    revalidateApplicationPaths(applicationId);

    return {
      success: true,
      applicationId,
    };
  } catch (error) {
    return handleApplicationError(error, "archive");
  }
}