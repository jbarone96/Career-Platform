import "server-only";

import { prisma } from "@/server/db/client";

export async function getDashboardApplications(
  userId: string,
) {
  return prisma.application.findMany({
    where: {
      userId,
      archivedAt: null,
    },
    select: {
      id: true,
      title: true,
      normalizedTitle: true,
      status: true,
      source: true,
      workLocation: true,
      salaryMin: true,
      salaryMax: true,
      targetSalary: true,
      currency: true,
      appliedAt: true,
      firstResponseAt: true,
      firstInterviewAt: true,
      offerReceivedAt: true,
      rejectedAt: true,
      updatedAt: true,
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

export async function getDashboardPreferences(
  userId: string,
) {
  return prisma.userPreferences.findUnique({
    where: {
      userId,
    },
    select: {
      weeklyApplicationTarget: true,
      dailyApplicationTarget: true,
      targetSalaryMin: true,
      targetSalaryMax: true,
      timezone: true,
      currency: true,
    },
  });
}

export type DashboardApplicationRecord = Awaited<
  ReturnType<typeof getDashboardApplications>
>[number];