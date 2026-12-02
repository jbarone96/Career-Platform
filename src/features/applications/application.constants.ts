import type {
  ApplicationStatus,
  ApplicationSource,
  WorkLocation,
} from "@/generated/prisma/enums";

export const APPLICATION_STATUS_LABELS: Record<
  ApplicationStatus,
  string
> = {
  SAVED: "Saved",
  APPLIED: "Applied",
  ACKNOWLEDGED: "Acknowledged",
  SCREENING: "Screening",
  INTERVIEWING: "Interviewing",
  ASSESSMENT: "Assessment",
  FINAL_ROUND: "Final round",
  OFFER: "Offer",
  ACCEPTED: "Accepted",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
  GHOSTED: "Ghosted",
};

export const APPLICATION_STATUS_COLORS: Record<
  ApplicationStatus,
  string
> = {
  SAVED: "bg-slate-500/10 text-slate-400",
  APPLIED: "bg-indigo-500/10 text-indigo-400",
  ACKNOWLEDGED: "bg-sky-500/10 text-sky-400",
  SCREENING: "bg-cyan-500/10 text-cyan-400",
  INTERVIEWING: "bg-violet-500/10 text-violet-400",
  ASSESSMENT: "bg-amber-500/10 text-amber-400",
  FINAL_ROUND: "bg-purple-500/10 text-purple-400",
  OFFER: "bg-emerald-500/10 text-emerald-400",
  ACCEPTED: "bg-green-500/10 text-green-400",
  REJECTED: "bg-red-500/10 text-red-400",
  WITHDRAWN: "bg-slate-500/10 text-slate-400",
  GHOSTED: "bg-zinc-500/10 text-zinc-400",
};

export const APPLICATION_SOURCE_LABELS: Record<
  ApplicationSource,
  string
> = {
  LINKEDIN: "LinkedIn",
  INDEED: "Indeed",
  GLASSDOOR: "Glassdoor",
  COMPANY_WEBSITE: "Company website",
  REFERRAL: "Referral",
  RECRUITER: "Recruiter",
  WELLFOUND: "Wellfound",
  ZIPRECRUITER: "ZipRecruiter",
  BUILTIN: "Built In",
  OTHER: "Other",
};

export const WORK_LOCATION_LABELS: Record<
  WorkLocation,
  string
> = {
  REMOTE: "Remote",
  HYBRID: "Hybrid",
  ONSITE: "On-site",
  UNKNOWN: "Unknown",
};

export const sourceOptions = Object.entries(
  APPLICATION_SOURCE_LABELS,
).map(([value, label]) => ({
  value,
  label,
}));

export const workLocationOptions = Object.entries(
  WORK_LOCATION_LABELS,
).map(([value, label]) => ({
  value,
  label,
}));

export const employmentOptions = [
  { value: "FULL_TIME", label: "Full-time" },
  { value: "PART_TIME", label: "Part-time" },
  { value: "CONTRACT", label: "Contract" },
  { value: "FREELANCE", label: "Freelance" },
  { value: "INTERNSHIP", label: "Internship" },
  { value: "TEMPORARY", label: "Temporary" },
  { value: "OTHER", label: "Other" },
];

export const experienceOptions = [
  { value: "INTERN", label: "Intern" },
  { value: "ENTRY", label: "Entry level" },
  { value: "MID", label: "Mid-level" },
  { value: "SENIOR", label: "Senior" },
  { value: "STAFF", label: "Staff" },
  { value: "PRINCIPAL", label: "Principal" },
  { value: "LEAD", label: "Lead" },
  { value: "MANAGER", label: "Manager" },
  { value: "DIRECTOR", label: "Director" },
  { value: "EXECUTIVE", label: "Executive" },
  { value: "UNKNOWN", label: "Unknown" },
];

export const priorityOptions = [
  { value: "LOW", label: "Low" },
  { value: "MEDIUM", label: "Medium" },
  { value: "HIGH", label: "High" },
  { value: "DREAM_JOB", label: "Dream job" },
];