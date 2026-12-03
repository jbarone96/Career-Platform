import { serve } from "inngest/next";

import { inngest } from "@/server/jobs/client";
import { healthCheck } from "@/server/jobs/functions/health-check";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [healthCheck],
});