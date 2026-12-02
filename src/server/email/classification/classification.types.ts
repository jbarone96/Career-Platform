import type {
  ApplicationStatus,
  EmailClassificationType,
} from "@/generated/prisma/client";

export interface ClassificationResult {
  type: EmailClassificationType;
  confidence: number;
  suggestedStatus: ApplicationStatus | null;
  reasoning: string;
}