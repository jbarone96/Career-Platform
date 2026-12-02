import "server-only";

import { prisma } from "@/server/db/client";

import type { ApplicationStatus } from "@/generated/prisma/enums";
import type { CreateApplicationData } from "@/features/applications/application.schema";

const RESPONSE_STATUSES: ApplicationStatus[] = [
  "ACKNOWLEDGED",
  "SCREENING",
  "INTERVIEWING",
  "ASSESSMENT",
  "FINAL_ROUND",
  "OFFER",
  "ACCEPTED",
  "REJECTED",
];

const INTERVIEW_STATUSES: ApplicationStatus[] = [
  "INTERVIEWING",
  "FINAL_ROUND",
];

const OFFER_STATUSES: ApplicationStatus[] = [
  "OFFER",
  "ACCEPTED",
];

interface ApplicationMilestones {
  status: ApplicationStatus;
  appliedAt: Date | null;
  firstResponseAt: Date | null;
  firstInterviewAt: Date | null;
  offerReceivedAt: Date | null;
  rejectedAt: Date | null;
  acceptedAt: Date | null;
  withdrawnAt: Date | null;
}

function normalize(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function getStatusMilestones(
  existing: ApplicationMilestones,
  status: ApplicationStatus,
  now: Date,
) {
  const changed = existing.status !== status;

  return {
    appliedAt:
      existing.appliedAt ??
      (changed && status !== "SAVED" ? now : null),

    firstResponseAt:
      existing.firstResponseAt ??
      (changed && RESPONSE_STATUSES.includes(status)
        ? now
        : null),

    firstInterviewAt:
      existing.firstInterviewAt ??
      (changed && INTERVIEW_STATUSES.includes(status)
        ? now
        : null),

    offerReceivedAt:
      existing.offerReceivedAt ??
      (changed && OFFER_STATUSES.includes(status)
        ? now
        : null),

    rejectedAt:
      existing.rejectedAt ??
      (changed && status === "REJECTED" ? now : null),

    acceptedAt:
      existing.acceptedAt ??
      (changed && status === "ACCEPTED" ? now : null),

    withdrawnAt:
      existing.withdrawnAt ??
      (changed && status === "WITHDRAWN" ? now : null),
  };
}

export async function createApplicationRecord(
  userId: string,
  data: CreateApplicationData,
) {
  return prisma.$transaction(async (tx) => {
    const normalizedName = normalize(data.company);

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

    const milestones = getStatusMilestones(
      {
        status: "SAVED",
        appliedAt: null,
        firstResponseAt: null,
        firstInterviewAt: null,
        offerReceivedAt: null,
        rejectedAt: null,
        acceptedAt: null,
        withdrawnAt: null,
      },
      data.status,
      now,
    );

    const application = await tx.application.create({
      data: {
        userId,
        companyId: company.id,

        title: data.title.trim(),
        normalizedTitle: normalize(data.title),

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

        ...milestones,

        appliedAt:
          data.status === "SAVED"
            ? null
            : data.appliedAt
              ? new Date(data.appliedAt)
              : now,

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

    if (data.notes?.trim()) {
      await tx.applicationNote.create({
        data: {
          userId,
          applicationId: application.id,
          content: data.notes.trim(),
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

    const normalizedName = normalize(data.company);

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

    const milestones = getStatusMilestones(
      existing,
      data.status,
      now,
    );

    const application = await tx.application.update({
      where: {
        userId_id: {
          userId,
          id: applicationId,
        },
        archivedAt: null,
        updatedAt: existing.updatedAt,
      },
      data: {
        companyId: company.id,

        title: data.title.trim(),
        normalizedTitle: normalize(data.title),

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

        ...milestones,

        appliedAt: data.appliedAt
          ? new Date(data.appliedAt)
          : milestones.appliedAt,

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

export async function updateApplicationStatusRecord(
  userId: string,
  applicationId: string,
  status: ApplicationStatus,
  reason?: string,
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

    if (existing.status === status) {
      return existing;
    }

    const now = new Date();

    const milestones = getStatusMilestones(
      existing,
      status,
      now,
    );

    const application = await tx.application.update({
      where: {
        userId_id: {
          userId,
          id: applicationId,
        },
        archivedAt: null,
        updatedAt: existing.updatedAt,
      },
      data: {
        status,
        ...milestones,
        lastActivityAt: now,
      },
    });

    await tx.applicationStatusHistory.create({
      data: {
        userId,
        applicationId,
        previousStatus: existing.status,
        newStatus: status,
        source: "MANUAL",
        reason:
          reason?.trim() ||
          "Application status updated manually",
        changedAt: now,
      },
    });

    return application;
  });
}

export async function addApplicationNoteRecord(
  userId: string,
  applicationId: string,
  content: string,
) {
  return prisma.$transaction(async (tx) => {
    const result = await tx.application.updateMany({
      where: {
        id: applicationId,
        userId,
        archivedAt: null,
      },
      data: {
        lastActivityAt: new Date(),
      },
    });

    if (result.count === 0) {
      throw new Error("Application not found");
    }

    return tx.applicationNote.create({
      data: {
        userId,
        applicationId,
        content: content.trim(),
      },
    });
  });
}

export async function archiveApplicationRecord(
  userId: string,
  applicationId: string,
) {
  const now = new Date();

  const result = await prisma.application.updateMany({
    where: {
      id: applicationId,
      userId,
      archivedAt: null,
    },
    data: {
      archivedAt: now,
      lastActivityAt: now,
    },
  });

  return result.count > 0;
}