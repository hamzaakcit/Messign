import { describe, expect, it } from 'vitest';
import {
  EmailStudioQaRejectedError,
  isEmailStudioNonRetryableError,
} from '../../engage/email-studio/errors.js';

describe('Email Studio non-retryable errors', () => {
  it('treats QA rejection as non-retryable', () => {
    expect(isEmailStudioNonRetryableError(new EmailStudioQaRejectedError('QA Critic rejected the email: x'))).toBe(true);
    expect(isEmailStudioNonRetryableError(new Error('QA Critic rejected the surgical revision: y'))).toBe(true);
    expect(isEmailStudioNonRetryableError(new Error('Fal timed out'))).toBe(false);
  });
});
