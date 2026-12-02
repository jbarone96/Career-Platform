export const applicationStatuses = {
  SAVED: {
    label: "Saved",
    color: "var(--status-saved)",
  },
  APPLIED: {
    label: "Applied",
    color: "var(--status-applied)",
  },
  ACKNOWLEDGED: {
    label: "Acknowledged",
    color: "var(--status-acknowledged)",
  },
  SCREENING: {
    label: "Screening",
    color: "var(--status-screening)",
  },
  INTERVIEWING: {
    label: "Interviewing",
    color: "var(--status-interviewing)",
  },
  ASSESSMENT: {
    label: "Assessment",
    color: "var(--status-assessment)",
  },
  FINAL_ROUND: {
    label: "Final round",
    color: "var(--status-final-round)",
  },
  OFFER: {
    label: "Offer",
    color: "var(--status-offer)",
  },
  ACCEPTED: {
    label: "Accepted",
    color: "var(--status-accepted)",
  },
  REJECTED: {
    label: "Rejected",
    color: "var(--status-rejected)",
  },
  WITHDRAWN: {
    label: "Withdrawn",
    color: "var(--status-withdrawn)",
  },
  GHOSTED: {
    label: "Ghosted",
    color: "var(--status-ghosted)",
  },
} as const;

export type ApplicationStatusKey =
  keyof typeof applicationStatuses;

export function getApplicationStatus(status: string) {
  return (
    applicationStatuses[status as ApplicationStatusKey] ?? {
      label: status,
      color: "var(--muted-foreground)",
    }
  );
}