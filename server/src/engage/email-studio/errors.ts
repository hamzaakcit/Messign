/**
 * Thrown when the QA Critic rejects compiled HTML. Not retryable — re-running the same
 * artifacts will fail the same gates (unsubscribe, assets, etc.).
 */
export class EmailStudioQaRejectedError extends Error {
  readonly code = 'EMAIL_STUDIO_QA_REJECTED' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EmailStudioQaRejectedError';
  }
}

/**
 * True when a pipeline/worker error should not be BullMQ-retried.
 */
export function isEmailStudioNonRetryableError(err: unknown): boolean {
  if (err instanceof EmailStudioQaRejectedError) return true;
  const message = err instanceof Error ? err.message : String(err);
  return /QA Critic rejected/i.test(message);
}
