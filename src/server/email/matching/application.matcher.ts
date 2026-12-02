import "server-only";

import type { Prisma } from "@/generated/prisma/client";

import {
  normalizeCompanyName,
  normalizeRoleName,
} from "./matching.utils";

interface MatchInput {
  userId: string;
  company: string | null;
  role: string | null;
}

export async function matchApplication(
  tx: Prisma.TransactionClient,
  input: MatchInput,
) {
  if (!input.company || !input.role) {
    return {
      type: "INCOMPLETE" as const,
      application: null,
    };
  }

  const applications = await tx.application.findMany({
    where: {
      userId: input.userId,
    },
    include: {
      company: true,
    },
  });

  const companyName = normalizeCompanyName(input.company);
  const roleName = normalizeRoleName(input.role);

  const matches = applications.filter(
    (application) =>
      normalizeCompanyName(application.company.name) ===
        companyName &&
      normalizeRoleName(application.title) === roleName,
  );

  if (matches.length === 1) {
    return {
      type: "EXACT" as const,
      application: matches[0],
    };
  }

  if (matches.length > 1) {
    return {
      type: "AMBIGUOUS" as const,
      application: null,
    };
  }

  return {
    type: "NONE" as const,
    application: null,
  };
}