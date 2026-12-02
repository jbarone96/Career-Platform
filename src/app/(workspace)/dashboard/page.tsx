import { Suspense } from "react";

import { requireUser } from "@/server/auth/require-user";
import { getDashboardData } from "@/server/services/dashboard.service";
import { getDashboardPreferences } from "@/server/repositories/analytics.repository";

import { DashboardOverview } from "@/features/dashboard/components/dashboard-overview";

async function DashboardContent() {
  const user = await requireUser();

  const [data, preferences] = await Promise.all([
    getDashboardData(user.id),
    getDashboardPreferences(user.id),
  ]);

  const firstName =
    user.name?.trim().split(/\s+/)[0] || "there";

  return (
    <DashboardOverview
      data={data}
      firstName={firstName}
      currency={preferences?.currency ?? "USD"}
    />
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={null}>
      <DashboardContent />
    </Suspense>
  );
}