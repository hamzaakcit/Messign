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
 * Emits a progress event to the organization and project rooms.
 */
export function emitEmailStudioProgress(
  organizationId: string,
  event: EmailStudioSocketProgressEvent,
): void {
  if (!ioRef) return;
  ioRef
    .to(`org:${organizationId}`)
    .to(`email-project:${event.projectId}`)
    .emit('email-studio:progress', event);
}
