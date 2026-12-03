import "server-only";

import { performance } from "node:perf_hooks";

export const GMAIL_EXECUTION_CONFIG = {
  executionBudgetMs: 120_000,
  requestTimeoutMs: 15_000,
  finalizationReserveMs: 20_000,

  maxDiscoveryPagesPerRun: 10,
  maxMetadataMessagesPerRun: 100,
  maxProcessedMessagesPerRun: 100,

  discoveryPageSize: 100,
  historyPageSize: 100,

  concurrency: 5,
} as const;

export interface GmailExecutionBudget {
  remainingMs(): number;
  canContinue(): boolean;
  canStartRequest(): boolean;
  requestTimeoutMs(): number;
}

export function createGmailExecutionBudget(
  durationMs: number =
    GMAIL_EXECUTION_CONFIG.executionBudgetMs,
): GmailExecutionBudget {
  if (
    !Number.isFinite(durationMs) ||
    durationMs <= 0
  ) {
    throw new Error(
      "Invalid Gmail execution budget.",
    );
  }

  const startedAt = performance.now();

  function remainingMs() {
    return Math.max(
      0,
      durationMs -
        (performance.now() - startedAt),
    );
  }

  function canContinue() {
    return (
      remainingMs() >
      GMAIL_EXECUTION_CONFIG.finalizationReserveMs
    );
  }

  function canStartRequest() {
    return (
      remainingMs() >
      GMAIL_EXECUTION_CONFIG.finalizationReserveMs +
        GMAIL_EXECUTION_CONFIG.requestTimeoutMs
    );
  }

  function requestTimeoutMs() {
    return Math.max(
      1,
      Math.floor(
        Math.min(
          GMAIL_EXECUTION_CONFIG.requestTimeoutMs,
          remainingMs() -
            GMAIL_EXECUTION_CONFIG.finalizationReserveMs,
        ),
      ),
    );
  }

  return {
    remainingMs,
    canContinue,
    canStartRequest,
    requestTimeoutMs,
  };
}