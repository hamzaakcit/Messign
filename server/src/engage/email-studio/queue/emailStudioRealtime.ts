/**
 * Socket.io bridge for Email Studio progress events (bound at server boot).
 */
import type { Server as SocketIOServer } from 'socket.io';

export interface EmailStudioSocketProgressEvent {
  projectId: string;
  stage: string;
  agentName: string;
  progressPercent: number;
  message: string;
  versionNumber?: number;
  previewHtml?: string;
  error?: string;
}

let ioRef: SocketIOServer | null = null;

/**
 * Binds the live Socket.io server used to stream Email Studio progress.
 */
export function bindEmailStudioSocket(io: SocketIOServer): void {
  ioRef = io;
}

/**
 * Emits a progress event to clients that joined `email-project:{id}`.
 * Socket.IO chained `.to()` is a union — broadcasting to org+project leaked every
 * project's progress (and preview HTML) to the whole organization.
 */
export function emitEmailStudioProgress(
  _organizationId: string,
  event: EmailStudioSocketProgressEvent,
): void {
  if (!ioRef) return;
  ioRef.to(`email-project:${event.projectId}`).emit('email-studio:progress', event);
}

/**
 * Signals that a full generation / revise job was accepted into the queue.
 */
export function emitEmailStudioQueued(organizationId: string, projectId: string): void {
  emitEmailStudioProgress(organizationId, {
    projectId,
    stage: 'queued',
    agentName: 'StudioOrchestrator',
    progressPercent: 1,
    message: 'Email Studio job queued.',
  });
}
