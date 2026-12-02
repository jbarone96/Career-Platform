"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";

import { requireUser } from "@/server/auth/require-user";
import { createApplication } from "@/server/services/application.service";

import type { ApplicationActionResult } from "./application.types";

export async function createApplicationAction(
  input: unknown,
): Promise<ApplicationActionResult> {
  const user = await requireUser();

  try {
    const application = await createApplication(
      user.id,
      input,
    );

    revalidatePath("/dashboard");
    revalidatePath("/applications");
    revalidatePath("/companies");
    revalidatePath("/analytics");

    return {
      success: true,
      applicationId: application.id,
    };
  } catch (error) {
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

    console.error("Application creation failed", error);

    return {
      success: false,
      message: "Unable to create application. Please try again.",
    };
  }
}