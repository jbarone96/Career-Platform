import type {
  ApplicationStatus,
  ApplicationSource,
  EmploymentType,
  WorkLocation,
  ApplicationPriority,
} from "@/generated/prisma/enums";

export interface ApplicationListItem {
  id: string;
  company: string;
  companyLogo: string | null;
  title: string;

  status: ApplicationStatus;
  source: ApplicationSource;
  employmentType: EmploymentType;
  workLocation: WorkLocation;
  priority: ApplicationPriority;

  salaryMin: number | null;
  salaryMax: number | null;
  currency: string;

  appliedAt: string | null;
  updatedAt: string;
  jobUrl: string | null;
  isFavorite: boolean;
}

export type ApplicationActionResult =
  | {
      success: true;
      applicationId: string;
    }
  | {
      success: false;
      message: string;
      errors?: Record<string, string[]>;
    };

export interface EditableApplication {
  id: string;

  company: string;
  title: string;

  jobUrl: string | null;
  requisitionId: string | null;
  description: string | null;

  status: ApplicationStatus;
  source: ApplicationSource;
  employmentType: EmploymentType;
  workLocation: WorkLocation;
  priority: ApplicationPriority;

  experienceLevel: string;
  location: string | null;

  salaryMin: number | null;
  salaryMax: number | null;
  targetSalary: number | null;
  currency: string;

  appliedAt: string | null;
  resumeVersion: string | null;
  coverLetterUsed: boolean;
}
