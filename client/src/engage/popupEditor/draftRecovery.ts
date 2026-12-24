import type { PopupDesignDocument } from '../../../../sdk/src/popupSchema.js';

/**
 * Phase 8D.6B: crash/power-loss recovery for the popup editor. `beforeunload` (see PopupEditorShell.tsx)
 * only helps when the tab gets a chance to warn — it does nothing for an actual crash, forced quit, or
 * power loss. This is a separate, best-effort safety net: the live document is mirrored into localStorage
 * as the user edits, and on the next time this campaign's draft is opened, a snapshot that is still safely
 * restorable (see `isStillRestorable`) is offered back, never applied automatically.
 *
 * Deliberately *not* a substitute for the real optimistic-concurrency contract (ADR-030): a snapshot is
 * only ever offered, never auto-applied, and only when its own recorded revision/draftId still matches the
 * server's current one — if anyone (including this same user, in another tab) saved since the snapshot was
 * taken, it is treated as stale and silently dropped rather than risking a confusing "restore" over newer
 * server state.
 */

export interface DraftRecoverySnapshot {
  draftId: string;
  revision: number;
  document: PopupDesignDocument;
  savedAt: string;
}

function storageKey(campaignId: string): string {
  return `messign:engage:popup-draft-recovery:${campaignId}`;
}

// localStorage can throw (private/incognito browsing with storage disabled, a full quota, a cookies-
// disabled policy) — recovery is a convenience, never something that may crash the editor or block a real
// save, so every operation here is best-effort and swallows its own errors.

export function saveRecoverySnapshot(campaignId: string, snapshot: DraftRecoverySnapshot): void {
  try {
    window.localStorage.setItem(storageKey(campaignId), JSON.stringify(snapshot));
  } catch {
    // best-effort only — losing the recovery snapshot is never worse than not having had one
  }
}

export function readRecoverySnapshot(campaignId: string): DraftRecoverySnapshot | null {
  try {
    const raw = window.localStorage.getItem(storageKey(campaignId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== 'object' || parsed === null
      || typeof (parsed as Partial<DraftRecoverySnapshot>).draftId !== 'string'
      || typeof (parsed as Partial<DraftRecoverySnapshot>).revision !== 'number'
      || typeof (parsed as Partial<DraftRecoverySnapshot>).savedAt !== 'string'
      || typeof (parsed as Partial<DraftRecoverySnapshot>).document !== 'object'
      || (parsed as Partial<DraftRecoverySnapshot>).document === null
    ) {
      return null;
    }
    return parsed as DraftRecoverySnapshot;
  } catch {
    return null;
  }
}

export function clearRecoverySnapshot(campaignId: string): void {
  try {
    window.localStorage.removeItem(storageKey(campaignId));
  } catch {
    // best-effort only
  }
}

/** A snapshot is only safe to offer when nothing has saved over it since — see the module doc above. */
export function isStillRestorable(snapshot: DraftRecoverySnapshot, openedDraftId: string, openedRevision: number): boolean {
  return snapshot.draftId === openedDraftId && snapshot.revision === openedRevision;
}
