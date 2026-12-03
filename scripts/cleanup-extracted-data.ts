import { loadEnvConfig } from "@next/env";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../src/generated/prisma/client";

import {
  cleanExtractedCompany,
  cleanExtractedRole,
  normalizeCompanyName,
  normalizeRoleName,
} from "../src/server/email/matching/matching.utils";

loadEnvConfig(process.cwd());

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is missing.");
}

const prisma = new PrismaClient({
  adapter: new PrismaNeon({
    connectionString,
  }),
});

const applyChanges = process.argv.includes("--apply");

interface CompanyCorrection {
  id: string;
  before: string;
  after: string;
  normalizedName: string;
  updatedAt: Date;
}

interface RoleCorrection {
  id: string;
  company: string;
  before: string;
  after: string;
  normalizedTitle: string;
  updatedAt: Date;
}

async function main() {
  const emailArgument = process.argv.find(
    (argument) => argument.startsWith("--email="),
  );

  const email = emailArgument
    ?.slice("--email=".length)
    .trim();

  if (!email) {
    throw new Error(
      "Provide the account email using --email=your@email.com",
    );
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
    },
  });

  if (!user) {
    throw new Error("User account not found.");
  }

  console.log("\nMISSION 2030 — DATA CLEANUP");
  console.log("==========================");
  console.log(`Account: ${user.email}`);
  console.log(
    `Mode: ${applyChanges ? "APPLY" : "DRY RUN"}`,
  );

  const [companies, applications] = await Promise.all([
    prisma.company.findMany({
      where: {
        userId: user.id,
      },
      orderBy: {
        name: "asc",
      },
    }),

    prisma.application.findMany({
      where: {
        userId: user.id,
      },
      include: {
        company: true,
      },
      orderBy: {
        createdAt: "asc",
      },
    }),
  ]);

  const companyCorrections: CompanyCorrection[] = [];
  const roleCorrections: RoleCorrection[] = [];

  const skipped: {
    type: string;
    value: string;
    reason: string;
  }[] = [];

  console.log(`\nCompanies scanned: ${companies.length}`);
  console.log(
    `Applications scanned: ${applications.length}`,
  );

  // Analyze company names.

  for (const company of companies) {
    const cleaned = cleanExtractedCompany(
      company.name,
    );

    if (!cleaned) {
      skipped.push({
        type: "Company",
        value: company.name,
        reason: "Unable to determine a valid company name",
      });

      continue;
    }

    if (cleaned === company.name) continue;

    const normalizedName = normalizeCompanyName(
      cleaned,
    );

    const collision = companies.some((other) => {
      if (other.id === company.id) return false;

      const otherCleaned =
        cleanExtractedCompany(other.name) ??
        other.name;

      return (
        other.normalizedName === normalizedName ||
        normalizeCompanyName(otherCleaned) ===
          normalizedName
      );
    });

    if (collision) {
      skipped.push({
        type: "Company",
        value: company.name,
        reason: `Potential duplicate: ${cleaned}`,
      });

      continue;
    }

    companyCorrections.push({
      id: company.id,
      before: company.name,
      after: cleaned,
      normalizedName,
      updatedAt: company.updatedAt,
    });
  }

  // Analyze application titles.

  for (const application of applications) {
    if (application.archivedAt) continue;

    const company =
      cleanExtractedCompany(
        application.company.name,
      ) ?? application.company.name;

    const cleaned = cleanExtractedRole(
      application.title,
      company,
    );

    if (!cleaned) {
      skipped.push({
        type: "Job title",
        value: application.title,
        reason: "Unable to determine a valid job title",
      });

      continue;
    }

    if (cleaned === application.title) continue;

    const normalizedTitle = normalizeRoleName(
      cleaned,
    );

    const collision = applications.some((other) => {
      if (other.id === application.id) return false;

      const otherCompany =
        cleanExtractedCompany(other.company.name) ??
        other.company.name;

      const otherTitle =
        cleanExtractedRole(
          other.title,
          otherCompany,
        ) ?? other.title;

      return (
        normalizeCompanyName(otherCompany) ===
          normalizeCompanyName(company) &&
        normalizeRoleName(otherTitle) ===
          normalizedTitle
      );
    });

    if (collision) {
      skipped.push({
        type: "Job title",
        value: application.title,
        reason: `Potential duplicate application: ${cleaned}`,
      });

      continue;
    }

    roleCorrections.push({
      id: application.id,
      company,
      before: application.title,
      after: cleaned,
      normalizedTitle,
      updatedAt: application.updatedAt,
    });
  }

  // Display proposed corrections.

  console.log("\nCOMPANY CORRECTIONS");
  console.log("-------------------");

  if (companyCorrections.length) {
    console.table(
      companyCorrections.map((correction) => ({
        Before: correction.before,
        After: correction.after,
      })),
    );
  } else {
    console.log("No company corrections required.");
  }

  console.log("\nJOB TITLE CORRECTIONS");
  console.log("---------------------");

  if (roleCorrections.length) {
    console.table(
      roleCorrections.map((correction) => ({
        Company: correction.company,
        Before: correction.before,
        After: correction.after,
      })),
    );
  } else {
    console.log("No job title corrections required.");
  }

  console.log("\nSKIPPED RECORDS");
  console.log("---------------");

  if (skipped.length) {
    console.table(skipped);
  } else {
    console.log("No ambiguous records detected.");
  }

  console.log("\nSUMMARY");
  console.log("-------");

  console.table({
    "Companies scanned": companies.length,
    "Applications scanned": applications.length,
    "Company corrections": companyCorrections.length,
    "Job title corrections": roleCorrections.length,
    "Skipped records": skipped.length,
    "Total proposed changes":
      companyCorrections.length +
      roleCorrections.length,
  });

  if (!applyChanges) {
    console.log(
      "\nDRY RUN COMPLETE — No database records modified.",
    );

    console.log(
      "Review the proposed corrections before applying.",
    );

    return;
  }

  if (
    companyCorrections.length === 0 &&
    roleCorrections.length === 0
  ) {
    console.log("\nNo changes to apply.");
    return;
  }

  // Apply all corrections in one transaction.
  // Any failure rolls back the entire batch.

  await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`
        SELECT pg_advisory_xact_lock(
          hashtext(${user.id})
        )::text
      `;

      for (const correction of companyCorrections) {
        const result = await tx.company.updateMany({
          where: {
            id: correction.id,
            userId: user.id,
            name: correction.before,
            updatedAt: correction.updatedAt,
          },
          data: {
            name: correction.after,
            normalizedName:
              correction.normalizedName,
          },
        });

        if (result.count !== 1) {
          throw new Error(
            `Company changed during cleanup: ${correction.before}`,
          );
        }
      }

      for (const correction of roleCorrections) {
        const result =
          await tx.application.updateMany({
            where: {
              id: correction.id,
              userId: user.id,
              title: correction.before,
              updatedAt: correction.updatedAt,
              archivedAt: null,
            },
            data: {
              title: correction.after,
              normalizedTitle:
                correction.normalizedTitle,
            },
          });

        if (result.count !== 1) {
          throw new Error(
            `Application changed during cleanup: ${correction.before}`,
          );
        }
      }
    },
    {
      timeout: 30000,
    },
  );

  console.log("\nCLEANUP COMPLETE");
  console.log("================");
  console.log(
    `Companies corrected: ${companyCorrections.length}`,
  );
  console.log(
    `Job titles corrected: ${roleCorrections.length}`,
  );
  console.log("Application IDs preserved.");
  console.log("Application statuses preserved.");
  console.log("Application history preserved.");
  console.log("Email associations preserved.");
}

main()
  .catch((error: unknown) => {
    console.error("\nCleanup failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });