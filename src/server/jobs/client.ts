import "server-only";

import { Inngest } from "inngest";

export const inngest = new Inngest({
  id: "career-platform",
  isDev: process.env.NODE_ENV === "development",
});