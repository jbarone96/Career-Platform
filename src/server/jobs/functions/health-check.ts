import "server-only";

import { inngest } from "../client";
import { prisma } from "@/server/db/client";

export const healthCheck = inngest.createFunction(
  {
    id: "health-check",
    name: "Background Job Health Check",
    triggers: {
      event: "system/health.check",
    },
    retries: 2,
  },
  async ({ step }) => {
    const database = await step.run(
      "verify-database-connection",
      async () => {
        await prisma.$queryRaw`SELECT 1`;

        return {
          connected: true,
        };
      },
    );

    return {
      success: true,
      database,
      checkedAt: new Date().toISOString(),
    };
  },
);