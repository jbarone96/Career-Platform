import "server-only";

import { prisma } from "@/server/db/client";

import type { CreateApplicationData } from "@/features/applications/application.schema";

export async function createApplicationRecord(
  userId: string,
  data: CreateApplicationData,
) {
  return prisma.$transaction(async (tx) => {
    const normalizedName = data.company
      .trim()
      .replace(/\s+/g, " ")
      .toLowerCase();

    const company = await tx.company.upsert({
      where: {
        userId_normalizedName: {
          userId,
          normalizedName,
        },
      },
      update: {},
      create: {
        userId,
        name: data.company,
        normalizedName,
      },
    });

    const now = new Date();

    const appliedAt =
      data.status === "SAVED"
        ? null
        : data.appliedAt
          ? new Date(data.appliedAt)
          : now;

    const application = await tx.application.create({
      data: {
        userId,
        companyId: company.id,

        title: data.title,
        normalizedTitle: data.title
          .trim()
          .replace(/\s+/g, " ")
          .toLowerCase(),

        jobUrl: data.jobUrl,
        requisitionId: data.requisitionId,
        description: data.description,

        status: data.status,
        source: data.source,
        priority: data.priority,
        employmentType: data.employmentType,
        workLocation: data.workLocation,
        experienceLevel: data.experienceLevel,

        location: data.location,
        salaryMin: data.salaryMin,
        salaryMax: data.salaryMax,
        targetSalary: data.targetSalary,
        currency: data.currency,

        resumeVersion: data.resumeVersion,
        coverLetterUsed: data.coverLetterUsed,

        appliedAt,
        lastActivityAt: now,
      },
    });

    await tx.applicationStatusHistory.create({
      data: {
        userId,
        applicationId: application.id,
        newStatus: application.status,
        source: "MANUAL",
        reason: "Application created",
      },
    });

    if (data.notes) {
      await tx.applicationNote.create({
        data: {
          userId,
          applicationId: application.id,
          content: data.notes,
        },
      });
    }

    return application;
  });
}

export async function getApplications(userId: string) {
  return prisma.application.findMany({
    where: {
      userId,
      archivedAt: null,
    },
    include: {
      company: {
        select: {
          name: true,
          logoUrl: true,
        },
      },
    },
    orderBy: {
      updatedAt: "desc",
    },
  });
}

export async function getApplicationById(
  userId: string,
  applicationId: string,
) {
  return prisma.application.findFirst({
    where: {
      id: applicationId,
      userId,
      archivedAt: null,
    },
    include: {
      company: true,
      notes: {
        orderBy: {
          createdAt: "desc",
        },
      },
      statusHistory: {
        orderBy: {
          changedAt: "desc",
        },
      },
      interviews: {
        orderBy: {
          scheduledAt: "asc",
        },
      },
    },
  });
}