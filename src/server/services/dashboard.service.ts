import "server-only";

import {
  getDashboardApplications,
  getDashboardPreferences,
} from "@/server/repositories/analytics.repository";

import { getApplicationStatus } from "@/constants/application-status";

import {
  calculatePercentage,
  calculateAverage,
  getDateKey,
  getWeekStartKey,
  shiftDateKey,
} from "@/features/dashboard/dashboard.utils";

import type {
  DashboardData,
  ApplicationActivity,
} from "@/features/dashboard/dashboard.types";

export async function getDashboardData(
  userId: string,
): Promise<DashboardData> {
  const [applications, preferences] = await Promise.all([
    getDashboardApplications(userId),
    getDashboardPreferences(userId),
  ]);

  const timezone =
    preferences?.timezone ?? "America/New_York";

  const currency = preferences?.currency ?? "USD";

  const today = getDateKey(new Date(), timezone);
  const weekStart = getWeekStartKey(today);
  const lastWeekStart = shiftDateKey(weekStart, -7);

  // All tracked applications, including saved positions
  // and applications with unknown submission dates.

  const totalApplications = applications.length;

  // Submitted applications are identified by their
  // lifecycle status or a recorded submission date.
  // An unknown submission date does not mean that
  // an application was never submitted.

  const submitted = applications.filter(
    (application) =>
      application.status !== "SAVED" ||
      application.appliedAt !== null,
  );

  const totalSubmitted = submitted.length;

  // Only date-dependent submission metrics require
  // a known application date.

  const datedApplications = submitted.filter(
    (application) => application.appliedAt !== null,
  );

  // Lifetime conversion milestones

  const totalResponses = submitted.filter(
    (application) => application.firstResponseAt !== null,
  ).length;

  const totalInterviews = submitted.filter(
    (application) => application.firstInterviewAt !== null,
  ).length;

  const totalOffers = submitted.filter(
    (application) => application.offerReceivedAt !== null,
  ).length;

  const totalRejections = submitted.filter(
    (application) => application.rejectedAt !== null,
  ).length;

  // Weekly application activity

  let applicationsThisWeek = 0;
  let applicationsLastWeek = 0;

  for (const application of datedApplications) {
    if (!application.appliedAt) continue;

    const date = getDateKey(
      application.appliedAt,
      timezone,
    );

    if (date >= weekStart && date <= today) {
      applicationsThisWeek++;
    } else if (
      date >= lastWeekStart &&
      date < weekStart
    ) {
      applicationsLastWeek++;
    }
  }

  // Compensation metrics

  const salaryValues = submitted.flatMap((application) => {
    if (application.currency !== currency) return [];

    if (application.targetSalary !== null) {
      return [application.targetSalary];
    }

    if (
      application.salaryMin !== null &&
      application.salaryMax !== null
    ) {
      return [
        (application.salaryMin + application.salaryMax) / 2,
      ];
    }

    const salary =
      application.salaryMin ?? application.salaryMax;

    return salary !== null ? [salary] : [];
  });

  // Application activity: trailing 30 calendar days

  const activityMap = new Map<
    string,
    ApplicationActivity
  >();

  for (let offset = 29; offset >= 0; offset--) {
    const date = shiftDateKey(today, -offset);

    activityMap.set(date, {
      date,
      applications: 0,
      responses: 0,
      interviews: 0,
      offers: 0,
    });
  }

  // Each milestone is counted independently.
  // A known response or interview date remains valid
  // even when the original application date is unknown.

  for (const application of submitted) {
    const events = [
      {
        date: application.appliedAt,
        key: "applications",
      },
      {
        date: application.firstResponseAt,
        key: "responses",
      },
      {
        date: application.firstInterviewAt,
        key: "interviews",
      },
      {
        date: application.offerReceivedAt,
        key: "offers",
      },
    ] as const;

    for (const event of events) {
      if (!event.date) continue;

      const key = getDateKey(event.date, timezone);
      const activity = activityMap.get(key);

      if (activity) {
        activity[event.key]++;
      }
    }
  }

  // Current status distribution

  const statusCounts = new Map<string, number>();

  for (const application of applications) {
    statusCounts.set(
      application.status,
      (statusCounts.get(application.status) ?? 0) + 1,
    );
  }

  const statuses = Array.from(statusCounts.entries())
    .map(([status, count]) => {
      const config = getApplicationStatus(status);

      return {
        status,
        label: config.label,
        count,
        color: config.color,
      };
    })
    .sort((a, b) => b.count - a.count);

  // Conversion milestones
  // Use submitted applications as the denominator,
  // not saved positions.

  const conversion = [
    {
      stage: "Applied",
      count: totalSubmitted,
      color: "var(--chart-1)",
    },
    {
      stage: "Responded",
      count: totalResponses,
      color: "var(--chart-2)",
    },
    {
      stage: "Interviewed",
      count: totalInterviews,
      color: "var(--chart-6)",
    },
    {
      stage: "Offers",
      count: totalOffers,
      color: "var(--chart-3)",
    },
  ].map((stage) => ({
    ...stage,
    percentage: calculatePercentage(
      stage.count,
      totalSubmitted,
    ),
  }));

  // Salary distribution

  const salaryBuckets = [
    { range: "<$100k", min: 0, max: 100000 },
    { range: "$100–125k", min: 100000, max: 125000 },
    { range: "$125–150k", min: 125000, max: 150000 },
    { range: "$150–175k", min: 150000, max: 175000 },
    { range: "$175–200k", min: 175000, max: 200000 },
    { range: "$200–250k", min: 200000, max: 250000 },
    { range: "$250k+", min: 250000, max: Infinity },
  ];

  const salaries =
    currency === "USD"
      ? salaryBuckets.map((bucket) => ({
          range: bucket.range,
          count: salaryValues.filter(
            (salary) =>
              salary >= bucket.min &&
              salary < bucket.max,
          ).length,
        }))
      : [];

  // Most frequently applied roles

  const roleCounts = new Map<
    string,
    { role: string; count: number }
  >();

  for (const application of submitted) {
    const key = (
      application.normalizedTitle ?? application.title
    )
      .trim()
      .toLowerCase();

    const existing = roleCounts.get(key);

    roleCounts.set(key, {
      role: existing?.role ?? application.title,
      count: (existing?.count ?? 0) + 1,
    });
  }

  const roles = Array.from(roleCounts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  // Recent applications

  const recentApplications = applications
    .slice(0, 8)
    .map((application) => ({
      id: application.id,
      company: application.company.name,
      companyLogo: application.company.logoUrl,
      title: application.title,
      status: application.status,
      source: application.source,
      workLocation: application.workLocation,
      salaryMin: application.salaryMin,
      salaryMax: application.salaryMax,
      currency: application.currency,
      appliedAt:
        application.appliedAt?.toISOString() ?? null,
      updatedAt: application.updatedAt.toISOString(),
    }));

  // Weekly application goal

  const weeklyTarget =
    preferences?.weeklyApplicationTarget ?? 50;

  return {
    metrics: {
      totalApplications,
      applicationsThisWeek,
      applicationsLastWeek,
      totalResponses,
      responseRate: calculatePercentage(
        totalResponses,
        totalSubmitted,
      ),
      totalInterviews,
      interviewRate: calculatePercentage(
        totalInterviews,
        totalSubmitted,
      ),
      totalOffers,
      offerRate: calculatePercentage(
        totalOffers,
        totalSubmitted,
      ),
      totalRejections,
      rejectionRate: calculatePercentage(
        totalRejections,
        totalSubmitted,
      ),
      averageTargetSalary: calculateAverage(salaryValues),
    },
    activity: Array.from(activityMap.values()),
    statuses,
    conversion,
    salaries,
    roles,
    recentApplications,
    weeklyGoal: {
      current: applicationsThisWeek,
      target: weeklyTarget,
      percentage: calculatePercentage(
        applicationsThisWeek,
        weeklyTarget,
      ),
      remaining: Math.max(
        weeklyTarget - applicationsThisWeek,
        0,
      ),
    },
  };
}