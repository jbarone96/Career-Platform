export interface ParsedGmailMessage {
  id: string;
  threadId: string | null;
  subject: string;
  senderName: string | null;
  senderEmail: string | null;
  snippet: string;
  body: string;
  receivedAt: Date;
}