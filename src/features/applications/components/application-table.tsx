"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import {
  Search,
  BriefcaseBusiness,
  CalendarDays,
  Trophy,
  Activity,
  ArrowUpDown,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";

import type { ApplicationListItem } from "../application.types";

import {
  APPLICATION_STATUS_LABELS,
  APPLICATION_SOURCE_LABELS,
  WORK_LOCATION_LABELS,
} from "../application.constants";

import { ApplicationStatusBadge } from "./application-status-badge";

interface ApplicationTableProps {
  applications: ApplicationListItem[];
}

type SortField =
  | "company"
  | "title"
  | "status"
  | "appliedAt"
  | "salaryMax"
  | "updatedAt";

type SortDirection = "asc" | "desc";

const inactiveStatuses = [
  "SAVED",
  "ACCEPTED",
  "REJECTED",
  "WITHDRAWN",
  "GHOSTED",
];

const interviewStatuses = [
  "INTERVIEWING",
  "ASSESSMENT",
  "FINAL_ROUND",
];

const selectClassName =
  "h-10 rounded-lg border border-border bg-background pl-3 pr-9 text-sm outline-none transition-colors focus:border-brand-accent";
  
function formatSalary(
  min: number | null,
  max: number | null,
  currency: string,
) {
  if (min === null && max === null) {
    return "—";
  }

  const format = (value: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(value);

  if (min !== null && max !== null) {
    return min === max
      ? format(min)
      : `${format(min)} – ${format(max)}`;
  }

  if (min !== null) {
    return `${format(min)}+`;
  }

  return `Up to ${format(max!)}`;
}

function formatDate(value: string | null) {
  if (!value) return "—";

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/New_York",
  }).format(new Date(value));
}

function getInitials(company: string): string {
  const words = company
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  return (
    words
      .slice(0, 2)
      .map((word) => Array.from(word)[0])
      .join("")
      .toUpperCase() || "?"
  );
}

export function ApplicationTable({
  applications,
}: ApplicationTableProps) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [source, setSource] = useState("ALL");
  const [location, setLocation] = useState("ALL");

  const [sortField, setSortField] =
    useState<SortField>("appliedAt");

  const [sortDirection, setSortDirection] =
    useState<SortDirection>("desc");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const metrics = useMemo(
    () => ({
      total: applications.length,

      active: applications.filter(
        (application) =>
          !inactiveStatuses.includes(application.status),
      ).length,

      interviews: applications.filter(
        (application) =>
          interviewStatuses.includes(application.status),
      ).length,

      offers: applications.filter(
        (application) =>
          application.status === "OFFER" ||
          application.status === "ACCEPTED",
      ).length,
    }),
    [applications],
  );

  const filteredApplications = useMemo(() => {
    const query = search.trim().toLowerCase();

    const filtered = applications.filter((application) => {
      const matchesSearch =
        !query ||
        application.company.toLowerCase().includes(query) ||
        application.title.toLowerCase().includes(query);

      const matchesStatus =
        status === "ALL" || application.status === status;

      const matchesSource =
        source === "ALL" || application.source === source;

      const matchesLocation =
        location === "ALL" ||
        application.workLocation === location;

      return (
        matchesSearch &&
        matchesStatus &&
        matchesSource &&
        matchesLocation
      );
    });

    return filtered.sort((a, b) => {
      const left = a[sortField];
      const right = b[sortField];

      // Unknown values always appear last.
      if (left === null && right === null) return 0;
      if (left === null) return 1;
      if (right === null) return -1;

      const comparison =
        typeof left === "number" &&
        typeof right === "number"
          ? left - right
          : String(left).localeCompare(String(right));

      return sortDirection === "asc"
        ? comparison
        : -comparison;
    });
  }, [
    applications,
    search,
    status,
    source,
    location,
    sortField,
    sortDirection,
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredApplications.length / pageSize),
  );

  const currentPage = Math.min(page, totalPages);

  const startIndex = (currentPage - 1) * pageSize;

  const visibleApplications = filteredApplications.slice(
    startIndex,
    startIndex + pageSize,
  );

  const hasFilters =
    search !== "" ||
    status !== "ALL" ||
    source !== "ALL" ||
    location !== "ALL";

  function handleSort(field: SortField) {
    if (field === sortField) {
      setSortDirection((previous) =>
        previous === "asc" ? "desc" : "asc",
      );
    } else {
      setSortField(field);
      setSortDirection(
        field === "company" || field === "title"
          ? "asc"
          : "desc",
      );
    }

    setPage(1);
  }

  function clearFilters() {
    setSearch("");
    setStatus("ALL");
    setSource("ALL");
    setLocation("ALL");
    setPage(1);
  }

  const summaryCards = [
    {
      label: "Total applications",
      value: metrics.total,
      icon: BriefcaseBusiness,
      color: "bg-indigo-500/10 text-indigo-400",
    },
    {
      label: "Active applications",
      value: metrics.active,
      icon: Activity,
      color: "bg-sky-500/10 text-sky-400",
    },
    {
      label: "In interview process",
      value: metrics.interviews,
      icon: CalendarDays,
      color: "bg-violet-500/10 text-violet-400",
    },
    {
      label: "Current offers / accepted",
      value: metrics.offers,
      icon: Trophy,
      color: "bg-emerald-500/10 text-emerald-400",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {summaryCards.map((card) => (
          <div
            key={card.label}
            className="surface-card p-5"
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                {card.label}
              </p>

              <div
                className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${card.color}`}
              >
                <card.icon className="size-4" />
              </div>
            </div>

            <p className="mt-4 text-3xl font-semibold tracking-tight tabular-nums">
              {card.value}
            </p>
          </div>
        ))}
      </div>

      <section className="surface-card overflow-hidden">
        <div className="space-y-4 border-b border-border p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold">
                All applications
              </h2>

              <p className="mt-1 text-xs text-muted-foreground">
                {applications.length} tracked opportunities
              </p>
            </div>

            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                <X className="size-3.5" />
                Clear filters
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

              <input
                type="search"
                aria-label="Search applications"
                placeholder="Search company or position..."
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-brand-accent"
              />
            </div>

            <select
              aria-label="Filter by status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              className={selectClassName}
            >
              <option value="ALL">All statuses</option>

              {Object.entries(
                APPLICATION_STATUS_LABELS,
              ).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by source"
              value={source}
              onChange={(event) => {
                setSource(event.target.value);
                setPage(1);
              }}
              className={selectClassName}
            >
              <option value="ALL">All sources</option>

              {Object.entries(
                APPLICATION_SOURCE_LABELS,
              ).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by work location"
              value={location}
              onChange={(event) => {
                setLocation(event.target.value);
                setPage(1);
              }}
              className={selectClassName}
            >
              <option value="ALL">All locations</option>

              {Object.entries(
                WORK_LOCATION_LABELS,
              ).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[950px] text-left text-sm">
            <thead className="border-b border-border bg-background/40 text-xs text-muted-foreground">
              <tr>
                {[
                  {
                    label: "Company / Position",
                    field: "company",
                  },
                  {
                    label: "Status",
                    field: "status",
                  },
                  {
                    label: "Compensation",
                    field: "salaryMax",
                  },
                ].map((column) => (
                  <th
                    key={column.field}
                    scope="col"
                    aria-sort={
                      sortField === column.field
                        ? sortDirection === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                    className="px-5 py-4 font-medium"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        handleSort(column.field as SortField)
                      }
                      className="inline-flex items-center gap-2 transition-colors hover:text-foreground"
                    >
                      {column.label}

                      <ArrowUpDown className="size-3" />
                    </button>
                  </th>
                ))}

                <th scope="col" className="px-5 py-4 font-medium">
                  Location
                </th>

                <th scope="col" className="px-5 py-4 font-medium">
                  Source
                </th>

                <th
                  scope="col"
                  aria-sort={
                    sortField === "appliedAt"
                      ? sortDirection === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                  className="px-5 py-4 font-medium"
                >
                  <button
                    type="button"
                    onClick={() => handleSort("appliedAt")}
                    className="inline-flex items-center gap-2 hover:text-foreground"
                  >
                    Applied
                    <ArrowUpDown className="size-3" />
                  </button>
                </th>

                <th scope="col" className="px-5 py-4 text-right font-medium">
                  Posting
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-border">
              {visibleApplications.map((application) => (
                <tr
                  key={application.id}
                  className="transition-colors hover:bg-surface-elevated/40"
                >
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-elevated text-xs font-semibold">
                        {getInitials(application.company)}
                      </div>

                      <div className="min-w-0">
                        <p className="font-medium">
                          {application.company}
                        </p>

                        <p className="mt-1 max-w-[320px] truncate text-xs text-muted-foreground">
                          {application.title}
                        </p>
                      </div>
                    </div>
                  </td>

                  <td className="px-5 py-4">
                    <ApplicationStatusBadge
                      status={application.status}
                    />
                  </td>

                  <td className="whitespace-nowrap px-5 py-4 text-xs tabular-nums">
                    {formatSalary(
                      application.salaryMin,
                      application.salaryMax,
                      application.currency,
                    )}
                  </td>

                  <td className="whitespace-nowrap px-5 py-4 text-xs text-muted-foreground">
                    {
                      WORK_LOCATION_LABELS[
                        application.workLocation
                      ]
                    }
                  </td>

                  <td className="whitespace-nowrap px-5 py-4 text-xs text-muted-foreground">
                    {
                      APPLICATION_SOURCE_LABELS[
                        application.source
                      ]
                    }
                  </td>

                  <td className="whitespace-nowrap px-5 py-4 text-xs text-muted-foreground">
                    {formatDate(application.appliedAt)}
                  </td>

                  <td className="px-5 py-4 text-right">
                    {application.jobUrl &&
                    /^https?:\/\//i.test(application.jobUrl) ? (
                      <a
                        href={application.jobUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${application.company} job posting`}
                        className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-elevated hover:text-brand-accent"
                      >
                        <ArrowUpRight className="size-4" />
                      </a>
                    ) : (
                      <span className="text-muted-foreground">
                        —
                      </span>
                    )}
                  </td>
                </tr>
              ))}

              {visibleApplications.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
                      <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-surface-elevated">
                        <BriefcaseBusiness className="size-6 text-muted-foreground" />
                      </div>

                      <h3 className="font-medium">
                        {hasFilters
                          ? "No matching applications"
                          : "No applications yet"}
                      </h3>

                      <p className="mt-2 max-w-sm text-xs leading-relaxed text-muted-foreground">
                        {hasFilters
                          ? "Try adjusting your search or filters."
                          : "Add your first application or connect Gmail to automatically import your opportunities."}
                      </p>

                      {hasFilters ? (
                        <button
                          type="button"
                          onClick={clearFilters}
                          className="mt-5 rounded-lg border border-border px-4 py-2 text-xs font-medium"
                        >
                          Clear filters
                        </button>
                      ) : (
                        <Link
                          href="/applications/new"
                          className="mt-5 rounded-lg bg-primary px-4 py-2 text-xs font-medium text-primary-foreground"
                        >
                          Add application
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border px-5 py-4">
          <p
            aria-live="polite"
            className="text-xs text-muted-foreground"
          >
            Showing{" "}
            {filteredApplications.length === 0
              ? 0
              : startIndex + 1}
            –
            {Math.min(
              startIndex + pageSize,
              filteredApplications.length,
            )}{" "}
            of {filteredApplications.length} applications
          </p>

          <div className="flex items-center gap-3">
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(1);
              }}
              className="h-8 rounded-md border border-border bg-background px-2 text-xs"
            >
              <option value={10}>10 per page</option>
              <option value={25}>25 per page</option>
              <option value={50}>50 per page</option>
              <option value={100}>100 per page</option>
            </select>

            <button
              type="button"
              aria-label="Previous page"
              disabled={currentPage <= 1}
              onClick={() =>
                setPage(Math.max(1, currentPage - 1))
              }
              className="flex size-8 items-center justify-center rounded-md border border-border hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronLeft className="size-4" />
            </button>

            <span className="text-xs tabular-nums text-muted-foreground">
              {currentPage} / {totalPages}
            </span>

            <button
              type="button"
              aria-label="Next page"
              disabled={currentPage >= totalPages}
              onClick={() =>
                setPage(
                  Math.min(totalPages, currentPage + 1),
                )
              }
              className="flex size-8 items-center justify-center rounded-md border border-border hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}