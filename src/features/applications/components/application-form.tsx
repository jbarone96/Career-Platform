"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, Plus, Save } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

import {
  createApplicationAction,
  updateApplicationAction,
} from "@/features/applications/application.actions";

import type { EditableApplication } from "@/features/applications/application.types";

import {
  APPLICATION_STATUS_LABELS,
  sourceOptions,
  employmentOptions,
  workLocationOptions,
  experienceOptions,
  priorityOptions,
} from "@/features/applications/application.constants";

interface FieldProps {
  name: string;
  label: string;
  placeholder?: string;
  type?: string;
  required?: boolean;
  defaultValue?: string;
  errors?: string[];
}

function Field({
  name,
  label,
  placeholder,
  type = "text",
  required,
  defaultValue,
  errors,
}: FieldProps) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>
        {label}
        {required && (
          <span className="ml-1 text-danger">*</span>
        )}
      </Label>

      <Input
        id={name}
        name={name}
        type={type}
        placeholder={placeholder}
        required={required}
        defaultValue={defaultValue}
        aria-invalid={!!errors?.length}
        min={type === "number" ? 0 : undefined}
        step={type === "number" ? 1 : undefined}
        className="h-10"
      />

      {errors?.map((error, index) => (
        <p key={index} className="text-xs text-danger">
          {error}
        </p>
      ))}
    </div>
  );
}

interface SelectFieldProps {
  name: string;
  label: string;
  options: readonly {
    value: string;
    label: string;
  }[];
  defaultValue?: string;
  errors?: string[];
}

function SelectField({
  name,
  label,
  options,
  defaultValue,
  errors,
}: SelectFieldProps) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>

      <select
        id={name}
        name={name}
        defaultValue={defaultValue}
        aria-invalid={!!errors?.length}
        className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none transition-colors focus:border-ring focus:ring-2 focus:ring-ring/20"
      >
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
          >
            {option.label}
          </option>
        ))}
      </select>

      {errors?.map((error, index) => (
        <p key={index} className="text-xs text-danger">
          {error}
        </p>
      ))}
    </div>
  );
}

interface ApplicationFormProps {
  application?: EditableApplication;
}

function toDateTimeInput(value?: string | null) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return date.toISOString().slice(0, 16);
}

const currencyOptions = [
  { value: "USD", label: "USD — US Dollar" },
  { value: "CAD", label: "CAD — Canadian Dollar" },
  { value: "GBP", label: "GBP — British Pound" },
  { value: "EUR", label: "EUR — Euro" },
  { value: "AUD", label: "AUD — Australian Dollar" },
];

export function ApplicationForm({
  application,
}: ApplicationFormProps) {
  const router = useRouter();

  const isEditing = Boolean(application);

  const returnUrl = application
    ? `/applications/${application.id}`
    : "/dashboard";

  const initialAppliedAt = toDateTimeInput(
    application?.appliedAt,
  );

  const availableCurrencies =
    application &&
    !currencyOptions.some(
      (option) => option.value === application.currency,
    )
      ? [
          ...currencyOptions,
          {
            value: application.currency,
            label: application.currency,
          },
        ]
      : currencyOptions;

  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  const [errors, setErrors] = useState<
    Record<string, string[]>
  >({});

  const [status, setStatus] = useState<string>(
    application?.status ?? "APPLIED",
  );

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (pending) return;

    const formData = new FormData(event.currentTarget);
    const values = Object.fromEntries(formData.entries());

    setPending(true);
    setMessage("");
    setErrors({});

    try {
      let appliedAt: string | undefined;

      if (
        typeof values.appliedAt === "string" &&
        values.appliedAt &&
        status !== "SAVED"
      ) {
        appliedAt =
          application?.appliedAt &&
          values.appliedAt === initialAppliedAt
            ? application.appliedAt
            : new Date(
                `${values.appliedAt}Z`,
              ).toISOString();
      }

      const input = {
        ...values,
        status,
        appliedAt,
        coverLetterUsed:
          formData.get("coverLetterUsed") === "on",
      };

      const result = application
        ? await updateApplicationAction(
            application.id,
            input,
          )
        : await createApplicationAction(input);

      if (!result.success) {
        setMessage(result.message);
        setErrors(result.errors ?? {});
        return;
      }

      router.push(returnUrl);
      router.refresh();
    } catch {
      setMessage(
        "Something went wrong. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6"
    >
      {/* Job information */}
      <section className="surface-card space-y-5 p-6">
        <div>
          <h2 className="text-base font-semibold">
            Job information
          </h2>

          <p className="mt-1 text-sm text-muted-foreground">
            Basic details about the position.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <Field
            name="company"
            label="Company"
            placeholder="e.g. Netflix"
            required
            defaultValue={application?.company ?? ""}
            errors={errors.company}
          />

          <Field
            name="title"
            label="Job title"
            placeholder="Senior Software Engineer"
            required
            defaultValue={application?.title ?? ""}
            errors={errors.title}
          />

          <Field
            name="jobUrl"
            label="Job posting URL"
            type="url"
            placeholder="https://..."
            defaultValue={application?.jobUrl ?? ""}
            errors={errors.jobUrl}
          />

          <Field
            name="requisitionId"
            label="Requisition ID"
            placeholder="Optional"
            defaultValue={
              application?.requisitionId ?? ""
            }
            errors={errors.requisitionId}
          />
        </div>

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="status">Status</Label>

            <select
              id="status"
              name="status"
              value={status}
              onChange={(event) =>
                setStatus(event.target.value)
              }
              aria-invalid={!!errors.status?.length}
              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none transition-colors focus:border-ring focus:ring-2 focus:ring-ring/20"
            >
              {Object.entries(APPLICATION_STATUS_LABELS)
                .filter(([value]) =>
                  isEditing
                    ? true
                    : ["APPLIED", "SAVED"].includes(value),
                )
                .map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
            </select>

            {errors.status?.map((error, index) => (
              <p
                key={index}
                className="text-xs text-danger"
              >
                {error}
              </p>
            ))}
          </div>

          <SelectField
            name="source"
            label="Application source"
            options={sourceOptions}
            defaultValue={
              application?.source ?? "LINKEDIN"
            }
            errors={errors.source}
          />

          <SelectField
            name="priority"
            label="Priority"
            options={priorityOptions}
            defaultValue={
              application?.priority ?? "MEDIUM"
            }
            errors={errors.priority}
          />

          <SelectField
            name="employmentType"
            label="Employment type"
            options={employmentOptions}
            defaultValue={
              application?.employmentType ?? "FULL_TIME"
            }
            errors={errors.employmentType}
          />

          <SelectField
            name="workLocation"
            label="Work arrangement"
            options={workLocationOptions}
            defaultValue={
              application?.workLocation ?? "UNKNOWN"
            }
            errors={errors.workLocation}
          />

          <SelectField
            name="experienceLevel"
            label="Experience level"
            options={experienceOptions}
            defaultValue={
              application?.experienceLevel ?? "UNKNOWN"
            }
            errors={errors.experienceLevel}
          />
        </div>

        <Field
          name="location"
          label="Job location"
          placeholder="e.g. United States"
          defaultValue={application?.location ?? ""}
          errors={errors.location}
        />

        <div className="space-y-2">
          <Label htmlFor="description">
            Job description
          </Label>

          <Textarea
            id="description"
            name="description"
            placeholder="Paste the job description here..."
            defaultValue={application?.description ?? ""}
            aria-invalid={!!errors.description?.length}
            rows={6}
          />

          {errors.description?.map((error, index) => (
            <p
              key={index}
              className="text-xs text-danger"
            >
              {error}
            </p>
          ))}
        </div>
      </section>

      {/* Compensation */}
      <section className="surface-card space-y-5 p-6">
        <div>
          <h2 className="text-base font-semibold">
            Compensation
          </h2>

          <p className="mt-1 text-sm text-muted-foreground">
            Track the advertised salary and your
            personal compensation target.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          <Field
            name="salaryMin"
            label="Minimum annual salary"
            type="number"
            placeholder="150000"
            defaultValue={
              application?.salaryMin?.toString() ?? ""
            }
            errors={errors.salaryMin}
          />

          <Field
            name="salaryMax"
            label="Maximum annual salary"
            type="number"
            placeholder="200000"
            defaultValue={
              application?.salaryMax?.toString() ?? ""
            }
            errors={errors.salaryMax}
          />

          <Field
            name="targetSalary"
            label="Target annual salary"
            type="number"
            placeholder="175000"
            defaultValue={
              application?.targetSalary?.toString() ?? ""
            }
            errors={errors.targetSalary}
          />
        </div>

        <div className="max-w-48">
          <SelectField
            name="currency"
            label="Currency"
            defaultValue={
              application?.currency ?? "USD"
            }
            options={availableCurrencies}
            errors={errors.currency}
          />
        </div>
      </section>

      {/* Application details */}
      <section className="surface-card space-y-5 p-6">
        <div>
          <h2 className="text-base font-semibold">
            Application details
          </h2>

          <p className="mt-1 text-sm text-muted-foreground">
            Keep track of your submission and supporting
            materials.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div hidden={status === "SAVED"}>
            <Field
              name="appliedAt"
              label="Application date and time (UTC)"
              type="datetime-local"
              defaultValue={initialAppliedAt}
              errors={errors.appliedAt}
            />
          </div>

          <Field
            name="resumeVersion"
            label="Resume version"
            placeholder="e.g. Frontend Resume v2"
            defaultValue={
              application?.resumeVersion ?? ""
            }
            errors={errors.resumeVersion}
          />
        </div>

        <label className="flex cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            name="coverLetterUsed"
            defaultChecked={
              application?.coverLetterUsed ?? false
            }
            className="size-4 accent-indigo-500"
          />

          Cover letter included
        </label>

        <div className="space-y-2">
          <Label htmlFor="notes">
            {isEditing ? "Add a note" : "Notes"}
          </Label>

          <Textarea
            id="notes"
            name="notes"
            rows={4}
            placeholder="Recruiter details, application context, follow-up plans..."
            aria-invalid={!!errors.notes?.length}
          />

          {isEditing && (
            <p className="text-xs text-muted-foreground">
              New notes are added to the existing
              application history.
            </p>
          )}

          {errors.notes?.map((error, index) => (
            <p
              key={index}
              className="text-xs text-danger"
            >
              {error}
            </p>
          ))}
        </div>
      </section>

      {message && (
        <div
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger/10 p-4 text-sm text-danger"
        >
          {message}
        </div>
      )}

      <div className="flex items-center justify-end gap-3">
        <Link
          href={returnUrl}
          className="inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-medium hover:bg-surface-hover"
        >
          Cancel
        </Link>

        <Button
          type="submit"
          disabled={pending}
          className="h-10 gap-2 px-5"
        >
          {pending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : isEditing ? (
            <Save className="size-4" />
          ) : (
            <Plus className="size-4" />
          )}

          {pending
            ? isEditing
              ? "Saving changes..."
              : "Creating application..."
            : isEditing
              ? "Save changes"
              : "Create application"}
        </Button>
      </div>
    </form>
  );
}