"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";

import { requireUser } from "@/server/auth/require-user";

import {
  approveEmailReview,
  dismissEmailReview,
  EmailReviewError,
} from "@/server/email/processing/review-queue";

import type {
  ReviewActionResult,
} from "./inbox.types";

function revalidateInboxPaths(
  applicationId?: string,
) {
  revalidatePath("/inbox");
  revalidatePath("/inbox/review");
  revalidatePath("/dashboard");
  revalidatePath("/applications");
  revalidatePath("/companies");
  revalidatePath("/analytics");
  revalidatePath("/goals");
  revalidatePath("/interviews");

  if (applicationId) {
    revalidatePath(
      `/applications/${applicationId}`,
    );

    revalidatePath(
      `/applications/${applicationId}/edit`,
    );
  }
}

function handleReviewError(
  error: unknown,
): ReviewActionResult {
  if (error instanceof EmailReviewError) {
    return {
      success: false,
      message: error.message,
    };
  }

  if (error instanceof ZodError) {
    return {
      success: false,
      message:
        error.issues[0]?.message ??
        "Please check the review information.",
    };
  }

  console.error("Email review failed", error);

  return {
    success: false,
    message:
      "Unable to resolve this review. Please refresh and try again.",
  };
}

export async function approveEmailReviewAction(
  reviewId: string,
  input: unknown,
): Promise<ReviewActionResult> {
  const user = await requireUser();

  try {
    const result = await approveEmailReview(
      user.id,
      reviewId,
      input,
    );

    revalidateInboxPaths(result.applicationId);

    return {
      success: true,
      applicationId: result.applicationId,
    };
  } catch (error) {
    return handleReviewError(error);
  }
}

export async function dismissEmailReviewAction(
  reviewId: string,
): Promise<ReviewActionResult> {
  const user = await requireUser();

  try {
    await dismissEmailReview(
      user.id,
      reviewId,
    );

    revalidateInboxPaths();

    return {
      success: true,
    };
  } catch (error) {
    return handleReviewError(error);
  }
}