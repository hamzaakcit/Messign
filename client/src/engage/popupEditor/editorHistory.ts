import type { useEditor } from '@craftjs/core';

/**
 * Undo/redo memory cap (Phase 8D.4E, architecture doc §7): Craft.js's own `History` class
 * (`@craftjs/utils`) is a single in-memory `timeline` array with no built-in cap — `actions.history.undo`/
 * `redo`/`throttle`/`ignore` are the only history surface it exposes through `actions`/`query`, with no
 * "trim" of its own. `useEditor().store.history` is the one escape hatch: the raw `History` instance,
 * with a plain, directly-mutable `timeline`/`pointer` (confirmed by reading the compiled class in
 * `@craftjs/utils`'s bundle — neither field is readonly, and nothing else references the array by
 * identity), so trimming it here is the one place this can be done without Craft providing a dedicated API.
 *
 * `pointer` marks the boundary between the undo-able past (`timeline[0..pointer]`) and the redo-able
 * future (`timeline[pointer+1..]`) — confirmed empirically (see `editorHistory.test.ts`) and by reading
 * `History.undo`/`redo`, which only ever touch `timeline[pointer]` before moving the pointer by one. Only
 * the past is ever actually "old"; trimming must never remove anything at or past `pointer + 1`, or it
 * would silently corrupt a pending redo rather than just forgetting ancient history. Capping to
 * `removeCount = Math.min(excess, pointer + 1)` keeps that guarantee even in the (ordinary) case where the
 * timeline is momentarily larger than the cap only because of a long redo-able future sitting past a
 * pointer that hasn't advanced past it yet.
 */
export const MAX_HISTORY_ENTRIES = 100;

type EditorStore = ReturnType<typeof useEditor>['store'];

export function capHistoryEntries(store: EditorStore, maxEntries: number = MAX_HISTORY_ENTRIES): void {
  const history = store.history;
  const excess = history.timeline.length - maxEntries;
  if (excess <= 0) return;
  const removeCount = Math.min(excess, history.pointer + 1);
  if (removeCount <= 0) return;
  history.timeline.splice(0, removeCount);
  history.pointer -= removeCount;
}
