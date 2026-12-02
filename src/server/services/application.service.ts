import "server-only";

import { z } from "zod";

import { ApplicationStatus } from "@/generated/prisma/enums";

import {
  createApplicationRecord,
  getApplications,
  getApplicationById,
  updateApplicationRecord,
  updateApplicationStatusRecord,
  addApplicationNoteRecord,
  archiveApplicationRecord,
} from "@/server/repositories/application.repository";

import { createApplicationSchema } from "@/features/applications/application.schema";

import type { ApplicationListItem } from "@/features/applications/application.types";

const updateStatusSchema = z.object({
  status: z.enum(ApplicationStatus),
  reason: z.string().trim().max(1000).optional(),
});

const addNoteSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Please enter a note.")
    .max(10000),
});

export async function createApplication(
  userId: string,
  input: unknown,
) {
  const data = createApplicationSchema.parse(input);

  return createApplicationRecord(userId, data);
}

export async function listApplications(
  userId: string,
): Promise<ApplicationListItem[]> {
  const applications = await getApplications(userId);

  return applications.map((application) => ({
    id: application.id,
    company: application.company.name,
    companyLogo: application.company.logoUrl,
    title: application.title,

    status: application.status,
    source: application.source,
    employmentType: application.employmentType,
    workLocation: application.workLocation,
    priority: application.priority,

    salaryMin: application.salaryMin,
    salaryMax: application.salaryMax,
    currency: application.currency,

    appliedAt:
      application.appliedAt?.toISOString() ?? null,

    updatedAt: application.updatedAt.toISOString(),
    jobUrl: application.jobUrl,
    isFavorite: application.isFavorite,
  }));
}

export async function getApplication(
  userId: string,
  applicationId: string,
) {
  return getApplicationById(userId, applicationId);
}

export async function updateApplication(
  userId: string,
  applicationId: string,
  input: unknown,
) {
  const data = createApplicationSchema.parse(input);

  return updateApplicationRecord(
    userId,
    applicationId,
    data,
  );
}

export async function updateApplicationStatus(
  userId: string,
  applicationId: string,
  input: unknown,
) {
  const data = updateStatusSchema.parse(input);

  return updateApplicationStatusRecord(
    userId,
    applicationId,
    data.status,
    data.reason,
  );
}

export async function addApplicationNote(
  userId: string,
  applicationId: string,
  input: unknown,
) {
  const data = addNoteSchema.parse(input);

  return addApplicationNoteRecord(
    userId,
    applicationId,
    data.content,
  );
}

export async function archiveApplication(
  userId: string,
  applicationId: string,
) {
  return archiveApplicationRecord(
    userId,
    applicationId,
  );
}