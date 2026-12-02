"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, Plus } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

import { createApplicationAction } from "@/features/applications/application.actions";

import {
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

export function ApplicationForm() {
  const router = useRouter();

  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<
    Record<string, string[]>
  >({});

  const [status, setStatus] = useState("APPLIED");

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (pending) return;

    const formData = new FormData(event.currentTarget);
    const values = Object.fromEntries(formData.entries());

    const appliedAt =
      typeof values.appliedAt === "string" &&
      values.appliedAt &&
      status !== "SAVED"
        ? new Date(values.appliedAt).toISOString()
        : undefined;

    const input = {
      ...values,
      status,
      appliedAt,
      coverLetterUsed:
        formData.get("coverLetterUsed") === "on",
    };

    setPending(true);
    setMessage("");
    setErrors({});

    try {
      const result = await createApplicationAction(input);

      if (!result.success) {
        setMessage(result.message);
        setErrors(result.errors ?? {});
        return;
      }

      router.push("/dashboard");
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
            errors={errors.company}
          />

          <Field
            name="title"
            label="Job title"
            placeholder="Senior Software Engineer"
            required
            errors={errors.title}
          />

          <Field
            name="jobUrl"
            label="Job posting URL"
            type="url"
            placeholder="https://..."
            errors={errors.jobUrl}
          />

          <Field
            name="requisitionId"
            label="Requisition ID"
            placeholder="Optional"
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
              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="APPLIED">Applied</option>
              <option value="SAVED">Saved</option>
            </select>
          </div>

          <SelectField
            name="source"
            label="Application source"
            options={sourceOptions}
            defaultValue="LINKEDIN"
            errors={errors.source}
          />

          <SelectField
            name="priority"
            label="Priority"
            options={priorityOptions}
            defaultValue="MEDIUM"
            errors={errors.priority}
          />

          <SelectField
            name="employmentType"
            label="Employment type"
            options={employmentOptions}
            defaultValue="FULL_TIME"
            errors={errors.employmentType}
          />

          <SelectField
            name="workLocation"
            label="Work arrangement"
            options={workLocationOptions}
            defaultValue="UNKNOWN"
            errors={errors.workLocation}
          />

          <SelectField
            name="experienceLevel"
            label="Experience level"
            options={experienceOptions}
            defaultValue="UNKNOWN"
            errors={errors.experienceLevel}
          />
        </div>

        <Field
          name="location"
          label="Job location"
          placeholder="e.g. United States"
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
            rows={6}
          />

          {errors.description?.map((error, index) => (
            <p key={index} className="text-xs text-danger">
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
            errors={errors.salaryMin}
          />

          <Field
            name="salaryMax"
            label="Maximum annual salary"
            type="number"
            placeholder="200000"
            errors={errors.salaryMax}
          />

          <Field
            name="targetSalary"
            label="Target annual salary"
            type="number"
            placeholder="175000"
            errors={errors.targetSalary}
          />
        </div>

        <div className="max-w-48">
          <SelectField
            name="currency"
            label="Currency"
            defaultValue="USD"
            options={[
              { value: "USD", label: "USD — US Dollar" },
              { value: "CAD", label: "CAD — Canadian Dollar" },
              { value: "GBP", label: "GBP — British Pound" },
              { value: "EUR", label: "EUR — Euro" },
              { value: "AUD", label: "AUD — Australian Dollar" },
            ]}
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
          {status !== "SAVED" && (
            <Field
              name="appliedAt"
              label="Application date and time"
              type="datetime-local"
              errors={errors.appliedAt}
            />
          )}

          <Field
            name="resumeVersion"
            label="Resume version"
            placeholder="e.g. Frontend Resume v2"
            errors={errors.resumeVersion}
          />
        </div>

        <label className="flex cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            name="coverLetterUsed"
            className="size-4 accent-indigo-500"
          />

          Cover letter included
        </label>

        <div className="space-y-2">
          <Label htmlFor="notes">Notes</Label>

          <Textarea
            id="notes"
            name="notes"
            rows={4}
            placeholder="Recruiter details, application context, follow-up plans..."
          />

          {errors.notes?.map((error, index) => (
            <p key={index} className="text-xs text-danger">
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
          href="/dashboard"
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
          ) : (
            <Plus className="size-4" />
          )}

          {pending
            ? "Creating application..."
            : "Create application"}
        </Button>
      </div>
    </form>
  );
}