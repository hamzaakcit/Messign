/**
 * BullMQ queue for AI Email Studio full generation and surgical revisions.
 */
import { Queue } from 'bullmq';
import type { ConnectionOptions } from 'bullmq';
import { z } from 'zod';
import { logWarn } from '../../log.js';
import { redisConnection } from '../../../queue/connection.js';

const connection = redisConnection as unknown as ConnectionOptions;

export const EMAIL_STUDIO_QUEUE_NAME = 'engage-ai-email-studio';

export const EmailStudioJobPayloadSchema = z.object({
  jobType: z.enum(['full_generation', 'surgical_revision']),
  organizationId: z.string().uuid(),
  userId: z.string().min(1),
  projectId: z.string().uuid(),
  prompt: z.string().trim().min(12).max(8000),
  brandContext: z.record(z.unknown()).optional(),
  /** Customer-facing copy locale (system prompts stay English). */
  language: z.enum(['en', 'tr']).optional().default('en'),
  parentVersion: z.number().int().positive().optional(),
  targetSectionId: z.string().min(1).max(64).optional(),
});

export type EmailStudioJobPayload = z.infer<typeof EmailStudioJobPayloadSchema>;

export const emailStudioQueue = new Queue<EmailStudioJobPayload>(EMAIL_STUDIO_QUEUE_NAME, {
  connection,
  defaultJobOptions: {
    attempts: 2,
    backoff: { type: 'exponential', delay: 3000 },
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 200 },
  },
});

emailStudioQueue.on('error', (err: Error) => {
  logWarn(`Queues ${EMAIL_STUDIO_QUEUE_NAME} error (Redis?)`, { message: err.message });
});

/**
 * Enqueues an Email Studio job after validating the payload.
 */
export async function enqueueEmailStudioJob(payload: EmailStudioJobPayload): Promise<string> {
  const data = EmailStudioJobPayloadSchema.parse(payload);
  const job = await emailStudioQueue.add(data.jobType, data, {
    jobId: `${data.jobType}:${data.projectId}:${Date.now()}`,
  });
  if (!job.id) throw new Error('Email Studio job was not assigned an id.');
  return job.id;
}
