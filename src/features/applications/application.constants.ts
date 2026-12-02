import {
  ApplicationSource,
  EmploymentType,
  WorkLocation,
  ExperienceLevel,
  ApplicationPriority,
  ApplicationStatus,
} from "@/generated/prisma/enums";

function createOptions<T extends string>(
  values: Record<string, T>,
) {
  return Object.values(values).map((value) => ({
    value,
    label: value
      .toLowerCase()
      .split("_")
      .map(
        (word) =>
          word.charAt(0).toUpperCase() + word.slice(1),
      )
      .join(" "),
  }));
}

export const sourceOptions = createOptions(ApplicationSource);
export const employmentOptions = createOptions(EmploymentType);
export const workLocationOptions = createOptions(WorkLocation);
export const experienceOptions = createOptions(ExperienceLevel);
export const priorityOptions = createOptions(ApplicationPriority);
export const statusOptions = createOptions(ApplicationStatus);