/**
 * Compatibility export for the Phase 2 filename (`queues/email-generation.worker.ts`).
 * Canonical queue + worker live under `../queue/`.
 */
export {
  EMAIL_STUDIO_QUEUE_NAME,
  emailStudioQueue,
  enqueueEmailStudioJob,
  EmailStudioJobPayloadSchema,
  type EmailStudioJobPayload,
} from '../queue/emailStudioQueue.js';

export {
  bindEmailStudioSocket,
  emitEmailStudioProgress,
  type EmailStudioSocketProgressEvent,
} from '../queue/emailStudioRealtime.js';

export { default as emailStudioWorker, processEmailStudioJob } from '../queue/emailStudioWorker.js';

import { emailStudioQueue } from '../queue/emailStudioQueue.js';
import emailStudioWorker from '../queue/emailStudioWorker.js';
import type { ConnectionOptions } from 'bullmq';
import type { Server as SocketIOServer } from 'socket.io';
import { bindEmailStudioSocket } from '../queue/emailStudioRealtime.js';
import { redisConnection } from '../../../queue/connection.js';

/**
 * Returns the shared Email Studio BullMQ queue (Redis connection is already bound).
 */
export function createEmailStudioQueue(_redisConnection?: ConnectionOptions) {
  void _redisConnection;
  void redisConnection;
  return emailStudioQueue;
}

/**
 * Binds Socket.io for progress events and returns the already-started Email Studio worker.
 */
export function startEmailStudioWorker(
  _redisConnection: ConnectionOptions | undefined,
  io: SocketIOServer,
) {
  void _redisConnection;
  bindEmailStudioSocket(io);
  return emailStudioWorker;
}
