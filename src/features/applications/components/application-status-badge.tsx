import type {
  ApplicationStatus,
} from "@/generated/prisma/enums";

import {
  APPLICATION_STATUS_COLORS,
  APPLICATION_STATUS_LABELS,
} from "../application.constants";

interface ApplicationStatusBadgeProps {
  status: ApplicationStatus;
}

export function ApplicationStatusBadge({
  status,
}: ApplicationStatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium ${APPLICATION_STATUS_COLORS[status]}`}
    >
      <span className="size-1.5 rounded-full bg-current" />

      {APPLICATION_STATUS_LABELS[status]}
    </span>
  );
}