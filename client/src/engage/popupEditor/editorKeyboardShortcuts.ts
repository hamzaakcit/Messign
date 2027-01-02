import { useEffect } from 'react';
import type { useEditor } from '@craftjs/core';
import { deleteNode, duplicateNode } from './structuralActions';

/**
 * Editor-wide keyboard shortcuts (architecture doc §8), consolidated into one module per the 8D.4E
 * checkpoint row rather than left inline in `PopupEditorShell.tsx` (where 8D.4D's Cmd/Ctrl+D and Delete/
 * Backspace shortcuts first landed) — all four shortcuts below dispatch to the exact same `actions.*`
 * calls the Layers/Properties panel buttons and toolbar use, never a second code path per input modality.
 *
 * Scoped to "no text input has focus" (checked via `document.activeElement`) — the one correctness-
 * critical detail the architecture doc calls out, so none of these ever fight a rename input's own native
 * Backspace/Delete, a property field's own text/number input, or a browser-native Cmd/Ctrl+Z inside one
 * (e.g. undoing a half-typed value in a text field should stay the field's own business, not reach
 * Craft's document-level history).
 *
 * "Text input" means an element the browser lets you type/edit *text* in — not every `<input>` tag.
 * `<input type="color">` is an `INPUT`, but it has no text caret and nothing to Backspace/Cmd+Z inside it;
 * tagName alone can't tell these apart, since `HTMLInputElement.type` is what actually distinguishes a
 * text box from a color swatch, checkbox, or range slider (confirmed as a real defect: with `tagName`
 * alone, clicking the color field's own `<input type="color">` left it focused, so the very next Cmd/
 * Ctrl+Z silently did nothing instead of reaching `actions.history.undo()`).
 */
type EditorQuery = ReturnType<typeof useEditor>['query'];
type EditorActions = ReturnType<typeof useEditor>['actions'];

const NON_TEXT_INPUT_TYPES = new Set([
  'checkbox', 'radio', 'color', 'range', 'date', 'time', 'datetime-local', 'month', 'week',
  'file', 'button', 'submit', 'reset', 'image', 'hidden',
]);

function isTextInputFocused(): boolean {
  const el = document.activeElement;
  if (!el) return false;
  if ((el as HTMLElement).isContentEditable) return true;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') return !NON_TEXT_INPUT_TYPES.has((el as HTMLInputElement).type);
  return false;
}

/** Whether the keys belong to a field, of any kind. Undo passes a tick box or a color box, deleting does not: whoever
 * presses Backspace there means the box, never the whole component (PX-19, C3). */
function isFieldFocused(): boolean {
  return isTextInputFocused() || document.activeElement?.tagName === 'INPUT';
}

export function useEditorKeyboardShortcuts(query: EditorQuery, actions: EditorActions): void {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent): void {
      if (isTextInputFocused()) return;
      const isCmdOrCtrl = e.metaKey || e.ctrlKey;

      // Redo is checked before undo: Shift+Cmd/Ctrl+Z must not also match the plain Cmd/Ctrl+Z branch.
      if (isCmdOrCtrl && e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        actions.history.redo();
        return;
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        actions.history.redo();
        return;
      }
      if (isCmdOrCtrl && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        actions.history.undo();
        return;
      }

      const selectedId = query.getEvent('selected').first() as string | undefined;
      if (!selectedId) return;
      if (isCmdOrCtrl && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        duplicateNode(actions, query, selectedId);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !isFieldFocused()) {
        e.preventDefault();
        deleteNode(actions, query, selectedId);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [query, actions]);
}
