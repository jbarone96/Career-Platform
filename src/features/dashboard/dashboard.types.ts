export interface DashboardMetrics {
  totalApplications: number;
  applicationsThisWeek: number;
  applicationsLastWeek: number;
  totalResponses: number;
  responseRate: number;
  totalInterviews: number;
  interviewRate: number;
  totalOffers: number;
  offerRate: number;
  totalRejections: number;
  rejectionRate: number;
  averageTargetSalary: number | null;
}

export interface ApplicationActivity {
  date: string;
  applications: number;
  responses: number;
  interviews: number;
  offers: number;
}

export interface ApplicationStatusDistribution {
  status: string;
  label: string;
  count: number;
  color: string;
}

export interface ConversionStage {
  stage: string;
  count: number;
  percentage: number;
  color: string;
}

export interface SalaryDistribution {
  range: string;
  count: number;
}

export interface RoleDistribution {
  role: string;
  count: number;
}

export interface RecentApplication {
  id: string;
  company: string;
  companyLogo: string | null;
  title: string;
  status: string;
  source: string;
  workLocation: string;
  salaryMin: number | null;
  salaryMax: number | null;
  appliedAt: string | null;
  updatedAt: string;
  currency: string;
}

export interface DashboardGoal {
  current: number;
  target: number;
  percentage: number;
  remaining: number;
}

export interface DashboardData {
  metrics: DashboardMetrics;
  activity: ApplicationActivity[];
  statuses: ApplicationStatusDistribution[];
  conversion: ConversionStage[];
  salaries: SalaryDistribution[];
  roles: RoleDistribution[];
  recentApplications: RecentApplication[];
  weeklyGoal: DashboardGoal;
}