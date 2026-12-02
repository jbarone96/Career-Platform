import { z } from "zod";

import {
  ApplicationStatus,
  ApplicationSource,
  EmploymentType,
  WorkLocation,
  ExperienceLevel,
  ApplicationPriority,
} from "@/generated/prisma/enums";

const optionalSalary = z.preprocess(
  (value) =>
    value === "" || value === null
      ? undefined
      : value,
  z.coerce.number().int().nonnegative().max(100000000).optional(),
);

const optionalUrl = z.preprocess(
  (value) => value === "" ? undefined : value,
  z.url().refine(
    (value) => /^https?:\/\//i.test(value),
    "Enter an HTTP or HTTPS URL",
  ).optional(),
);

export const createApplicationSchema = z
  .object({
    company: z.string().trim().min(1).max(200),
    title: z.string().trim().min(1).max(200),

    jobUrl: optionalUrl,
    requisitionId: z.string().trim().max(100).optional(),
    description: z.string().max(50000).optional(),

    status: z.enum(ApplicationStatus).default("APPLIED"),
    source: z.enum(ApplicationSource).default("OTHER"),
    employmentType: z.enum(EmploymentType).default("FULL_TIME"),
    workLocation: z.enum(WorkLocation).default("UNKNOWN"),
    experienceLevel: z.enum(ExperienceLevel).default("UNKNOWN"),
    priority: z.enum(ApplicationPriority).default("MEDIUM"),

    location: z.string().trim().max(200).optional(),

    salaryMin: optionalSalary,
    salaryMax: optionalSalary,
    targetSalary: optionalSalary,

    currency: z.string().regex(/^[A-Z]{3}$/).default("USD"),

    resumeVersion: z.string().trim().max(100).optional(),
    coverLetterUsed: z.boolean().default(false),

    appliedAt: z.iso.datetime({ offset: true }).optional(),
    notes: z.string().trim().max(10000).optional(),
  })
  .refine(
    (data) =>
      data.salaryMin === undefined ||
      data.salaryMax === undefined ||
      data.salaryMin <= data.salaryMax,
    {
      message: "Maximum salary must be greater than or equal to minimum salary.",
      path: ["salaryMax"],
    },
  );

export type CreateApplicationInput = z.input<
  typeof createApplicationSchema
>;

export type CreateApplicationData = z.output<
  typeof createApplicationSchema
>;