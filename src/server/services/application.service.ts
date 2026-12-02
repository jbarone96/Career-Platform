import "server-only";

import {
  createApplicationRecord,
  getApplications,
  getApplicationById,
  updateApplicationRecord,
  archiveApplicationRecord,
} from "@/server/repositories/application.repository";

import { createApplicationSchema } from "@/features/applications/application.schema";

import type { ApplicationListItem } from "@/features/applications/application.types";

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

    appliedAt: application.appliedAt?.toISOString() ?? null,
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

export async function archiveApplication(
  userId: string,
  applicationId: string,
) {
  return archiveApplicationRecord(
    userId,
    applicationId,
  );
}