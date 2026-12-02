import type {
  ApplicationStatus,
  EmailClassificationType,
} from "@/generated/prisma/enums";

export interface InboxApplicationOption {
  id: string;
  company: string;
  title: string;
  status: ApplicationStatus;
  appliedAt: string | null;
}

export interface EmailReviewItem {
  id: string;
  emailMessageId: string;
  applicationId: string | null;

  subject: string | null;
  senderName: string | null;
  senderEmail: string | null;
  snippet: string | null;
  receivedAt: string;

  classification: EmailClassificationType | null;

  suggestedCompany: string | null;
  suggestedTitle: string | null;
  suggestedStatus: ApplicationStatus | null;

  confidence: number | null;
  reason: string | null;
}

export interface EmailReviewQueueData {
  items: EmailReviewItem[];
  applications: InboxApplicationOption[];

  counts: {
    pending: number;
    approved: number;
    dismissed: number;
  };
}

export type ReviewActionResult =
  | {
      success: true;
      applicationId?: string;
    }
  | {
      success: false;
      message: string;
    };