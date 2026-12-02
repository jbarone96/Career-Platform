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

export async function updateApplicationRecord(
  userId: string,
  applicationId: string,
  data: CreateApplicationData,
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.application.findFirst({
      where: {
        id: applicationId,
        userId,
        archivedAt: null,
      },
    });

    if (!existing) {
      throw new Error("Application not found");
    }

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
        name: data.company.trim(),
        normalizedName,
      },
    });

    const now = new Date();
    const statusChanged = existing.status !== data.status;

    const responseStatuses = [
      "SCREENING",
      "INTERVIEWING",
      "ASSESSMENT",
      "FINAL_ROUND",
      "OFFER",
      "ACCEPTED",
      "REJECTED",
    ];

    const interviewStatuses = [
      "INTERVIEWING",
      "FINAL_ROUND",
    ];

    const application = await tx.application.update({
      where: {
        userId_id: {
          userId,
          id: applicationId,
        },
      },
      data: {
        companyId: company.id,

        title: data.title.trim(),
        normalizedTitle: data.title
          .trim()
          .replace(/\s+/g, " ")
          .toLowerCase(),

        jobUrl: data.jobUrl ?? null,
        requisitionId: data.requisitionId || null,
        description: data.description || null,

        status: data.status,
        source: data.source,
        priority: data.priority,
        employmentType: data.employmentType,
        workLocation: data.workLocation,
        experienceLevel: data.experienceLevel,

        location: data.location || null,
        salaryMin: data.salaryMin ?? null,
        salaryMax: data.salaryMax ?? null,
        targetSalary: data.targetSalary ?? null,
        currency: data.currency,

        resumeVersion: data.resumeVersion || null,
        coverLetterUsed: data.coverLetterUsed,

        appliedAt: data.appliedAt
          ? new Date(data.appliedAt)
          : existing.appliedAt ??
            (data.status === "SAVED" ? null : now),

        firstResponseAt:
          existing.firstResponseAt ??
          (statusChanged &&
          responseStatuses.includes(data.status)
            ? now
            : null),

        firstInterviewAt:
          existing.firstInterviewAt ??
          (statusChanged &&
          interviewStatuses.includes(data.status)
            ? now
            : null),

        offerReceivedAt:
          existing.offerReceivedAt ??
          (statusChanged &&
          ["OFFER", "ACCEPTED"].includes(data.status)
            ? now
            : null),

        rejectedAt:
          existing.rejectedAt ??
          (statusChanged && data.status === "REJECTED"
            ? now
            : null),

        acceptedAt:
          existing.acceptedAt ??
          (statusChanged && data.status === "ACCEPTED"
            ? now
            : null),

        withdrawnAt:
          existing.withdrawnAt ??
          (statusChanged && data.status === "WITHDRAWN"
            ? now
            : null),

        lastActivityAt: now,
      },
    });

    if (statusChanged) {
      await tx.applicationStatusHistory.create({
        data: {
          userId,
          applicationId,
          previousStatus: existing.status,
          newStatus: data.status,
          source: "MANUAL",
          reason: "Application status updated",
        },
      });
    }

    if (data.notes?.trim()) {
      await tx.applicationNote.create({
        data: {
          userId,
          applicationId,
          content: data.notes.trim(),
        },
      });
    }

    return application;
  });
}

export async function archiveApplicationRecord(
  userId: string,
  applicationId: string,
) {
  const result = await prisma.application.updateMany({
    where: {
      id: applicationId,
      userId,
      archivedAt: null,
    },
    data: {
      archivedAt: new Date(),
      lastActivityAt: new Date(),
    },
  });

  return result.count > 0;
}