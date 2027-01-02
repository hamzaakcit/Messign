import { readFileSync } from 'fs';
import { expect, test, type Page } from '@playwright/test';
import { answerDemoSignIn } from './demoSignIn';

/**
 * Phase 8D.3 Finalization §8/§15: durable browser-level coverage for the two defects found and fixed in this
 * work package — a real server, a real Craft.js canvas, no mocked frontend state. Mirrors the manual two-tab
 * verification done during that work, formalized as Workflow G1 (repeated saves in one session) and Workflow
 * G2 (a genuine two-session conflict, not the false one the fix removes). A third suite measures the viewport
 * toggle's actual rendered width, the same way the regression was first confirmed, rather than only asserting
 * on CSS values a flex layout could still be overriding.
 */
interface Seed { email: string; password: string; installationId: string }
const seed = (): Seed => JSON.parse(readFileSync('e2e-engage/.auth/seed.json', 'utf8')) as Seed;
const suffix = Date.now().toString(36);

async function signIn(page: Page): Promise<void> {
  const s = seed();
  await answerDemoSignIn(page);
  await page.goto('/login');
  await page.getByTestId('login-email').fill(s.email);
  await page.getByTestId('login-password').fill(s.password);
  await page.getByTestId('login-submit').click();
  await expect(page).toHaveURL(/\/marketing$/, { timeout: 30_000 });
}

/** From a signed-in `/marketing` page, to the pop-up campaign list for the seeded installation. */
async function openPopupList(page: Page): Promise<void> {
  const s = seed();
  await page.getByTestId('hub-tab-website').click();
  await page.getByTestId('website-area-popups').click();
  await page.getByTestId(`installation-${s.installationId}`).click();
  await expect(page.getByTestId('website-popups')).toBeVisible();
}

async function createCampaign(page: Page, name: string, format?: string): Promise<void> {
  await page.getByTestId('popup-new').click();
  await page.getByTestId('popup-new-name').fill(name);
  if (format) await page.getByTestId('popup-new-format').selectOption(format);
  await page.getByTestId('popup-new-create').click();
  await expect(page.getByTestId('editor-toolbar')).toBeVisible();
}

/** Opens a campaign already visible in the list — used by a second tab, which has no local creation state to reuse. */
// Playwright's own `locator.fill()` on `<input type="color">` sets `element.value = value` directly
// (see playwright-core's injected fill(): the `kInputTypesToSetValue` path for color/date/time/range/etc.
// does a plain assignment, not the native-prototype-setter trick it needs for a React-controlled input).
// React patches the instance's `value` setter to track "last known value"; a plain assignment runs that
// same patched setter, so React sees no change and never fires the synthetic `input`/`change` handlers —
// the native color picker's own browser-level drag, which this simulates, does not go through `.value =`
// at all, so it is unaffected. Bypassing the instance setter via the real prototype's one, as a genuine
// user-driven value change would, is required for the commit to actually reach Craft's `onCommit`.
async function setColorInputValue(page: Page, testId: string, value: string): Promise<void> {
  await page.getByTestId(testId).evaluate((el, v) => {
    const input = el as HTMLInputElement;
    const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
    nativeSetter.call(input, v);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

async function openCampaignByName(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: new RegExp(name) }).click();
  await expect(page.getByTestId('editor-toolbar')).toBeVisible();
}

const heading = (page: Page) => page.getByTestId('library-item-heading');

test.describe('pop-up editor: consecutive saves and genuine conflicts', () => {
  test('G1: several sequential edit-and-save cycles in one session succeed, with no false conflict', async ({ page }) => {
    await signIn(page);
    await openPopupList(page);
    await createCampaign(page, `G1 ${suffix}`);

    for (let i = 0; i < 3; i += 1) {
      await heading(page).click();
      await page.getByTestId('toolbar-save').click();
      await expect(page.getByTestId('save-status')).toHaveText('Saved');
      await expect(page.getByTestId('popup-conflict-banner')).toHaveCount(0);
    }
  });

  test('G2: a genuine two-session conflict is still reported correctly after the first session saves', async ({ page, context }) => {
    await signIn(page);
    await openPopupList(page);
    const name = `G2 ${suffix}`;
    await createCampaign(page, name);

    // A second tab, signed in independently — the same thing two real browser tabs give, which is how the
    // original false-conflict defect was first ruled out as a real two-tab issue during this work package.
    const pageB = await context.newPage();
    await signIn(pageB);
    await openPopupList(pageB);
    await openCampaignByName(pageB, name);

    // Session A edits and saves first — succeeds, and genuinely advances the draft's revision.
    await heading(page).click();
    await page.getByTestId('toolbar-save').click();
    await expect(page.getByTestId('save-status')).toHaveText('Saved');

    // Session B never saw A's save — it is still holding the token it opened with, so its own save is a real
    // conflict (never silently resolved, and the fix for the false-conflict defect must not weaken this).
    await heading(pageB).click();
    await pageB.getByTestId('toolbar-save').click();
    await expect(pageB.getByTestId('popup-conflict-banner')).toBeVisible();
    await expect(pageB.getByTestId('save-status')).toHaveText('Save conflict');

    // Reloading the latest draft, after confirming, recovers cleanly — no leftover conflict or unsaved state.
    await pageB.getByTestId('popup-conflict-reload').click();
    await pageB.getByTestId('popup-conflict-reload-confirm').click();
    await expect(pageB.getByTestId('popup-conflict-banner')).toHaveCount(0);
    await expect(pageB.getByTestId('save-status')).toHaveCount(0);
    await pageB.close();
  });
});

test.describe('pop-up editor: the viewport toggle produces distinct, measured widths', () => {
  for (const size of [{ width: 1280, height: 800 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
    test(`at ${size.width}x${size.height}, desktop/tablet/mobile each render a different width`, async ({ page }) => {
      await page.setViewportSize(size);
      await signIn(page);
      await openPopupList(page);
      await createCampaign(page, `Viewport ${size.width} ${suffix}`);

      const widths: Record<'desktop' | 'tablet' | 'mobile', number> = { desktop: 0, tablet: 0, mobile: 0 };
      for (const v of ['desktop', 'tablet', 'mobile'] as const) {
        await page.getByTestId(`viewport-${v}`).click();
        const box = await page.getByTestId('simulated-page').boundingBox();
        expect(box, `simulated-page should have a measurable box in ${v} mode`).not.toBeNull();
        widths[v] = box!.width;
      }
      // The real-browser measurement the viewport defect was originally confirmed with — not just that the
      // three buttons set different CSS values, but that the rendered page actually ends up a different size.
      expect(widths.mobile).toBeLessThan(widths.tablet);
      expect(widths.tablet).toBeLessThan(widths.desktop);

      // The Phase 8D.5 boundary: changing preview mode must never create dirty state or touch the server revision.
      await expect(page.getByTestId('save-status')).toHaveCount(0);
    });
  }
});

test.describe('pop-up editor: Layers panel rename and reordering (Phase 8D.4B)', () => {
  test('a real double-click rename, reset-to-automatic, and an Up-button reorder all work against the live Craft.js tree', async ({ page }) => {
    await signIn(page);
    await openPopupList(page);
    await createCampaign(page, `Layers ${suffix}`);

    // Insert a heading, then a button, via the existing keyboard/click-accessible insertion path — both
    // land as root-level siblings, heading first.
    await heading(page).click();
    await page.getByTestId('library-item-button').click();

    await page.getByTestId('tab-layers').click();
    const layersPanel = page.getByTestId('layers-panel');
    const rows = layersPanel.getByRole('treeitem');
    // Row 0 is always the root container; insertion order puts the heading at row 1, the button at row 2.
    // Locating by position (not by text) survives the rename below, which replaces the heading row's own
    // text content with a plain "Hero Headline" — a `hasText: 'Heading'` filter would stop matching it.
    const headingRow = rows.nth(1);
    const buttonRow = rows.nth(2);
    await expect(headingRow).toContainText('Heading');
    await expect(buttonRow).toContainText('Button');

    // Rename the heading layer: double-click its label to enter inline edit, type a custom name, commit
    // with Enter. The Rename/reset/reorder controls are CSS :hover-revealed (Tailwind `group-hover`), so
    // a real pointer hover — not just a click — is required first, exactly as a user would discover them.
    await headingRow.hover();
    await headingRow.locator('[data-testid^="layer-label-"]').dblclick();
    const renameInput = layersPanel.locator('input[data-testid^="layer-rename-input-"]');
    await expect(renameInput).toBeVisible();
    await renameInput.fill('Hero Headline');
    await renameInput.press('Enter');
    await expect(headingRow).toContainText('Hero Headline');
    await expect(headingRow).not.toContainText('Heading — Hero Headline');

    // Reset-to-automatic: only offered once a custom name exists, removes it, auto name comes back.
    await headingRow.hover();
    await headingRow.getByLabel('Reset to automatic name').click();
    await expect(headingRow).not.toContainText('Hero Headline');
    await expect(headingRow).toContainText('Heading');

    // Reorder: the button (inserted second, so below the heading) moves up one slot via the real engine's
    // `actions.move`, swapping with the heading — verified by DOM order, not just that a click happened.
    await buttonRow.hover();
    await buttonRow.getByLabel('Move up').click();
    await expect(rows.nth(1)).toContainText('Button');
    await expect(rows.nth(2)).toContainText('Heading');

    // None of this is persisted-but-unsaved by accident, and none of it touched the save/conflict machinery.
    await expect(page.getByTestId('popup-conflict-banner')).toHaveCount(0);
  });
});

test.describe('pop-up editor: native pointer drag-and-drop (Phase 8D.4C)', () => {
  // `locator.dragTo()` drives Playwright's own mouse-input simulation, which genuinely triggers the
  // browser's native HTML5 drag-and-drop session for a `draggable="true"` element — unlike a plain
  // synthetic mousedown/mousemove/mouseup sequence, which this phase's manual browser-pane verification
  // confirmed does *not* start a native drag. This is the one tool in this test file that can actually
  // prove Craft.js's own `connect`/`drag` wiring — already present on every canvas component, and now
  // also on every Layers-panel row's grip handle — really moves a node when dragged, not just that the
  // underlying `actions.move` call works when invoked directly (already covered above and in the real-
  // Craft.js-engine RTL suite).
  test('dragging a canvas node onto another canvas node reorders them in the live tree', async ({ page }) => {
    await signIn(page);
    await openPopupList(page);
    await createCampaign(page, `Canvas Drag ${suffix}`);

    await heading(page).click();
    await page.getByTestId('library-item-button').click();
    const canvasHeading = page.locator('[data-testid="editor-canvas"] h1, [data-testid="editor-canvas"] h2, [data-testid="editor-canvas"] h3');
    const canvasButton = page.locator('[data-testid="editor-canvas"] button', { hasText: 'Button' });
    await expect(canvasHeading).toBeVisible();
    await expect(canvasButton).toBeVisible();

    // The button was inserted second (so it is below the heading); dragging it onto the heading's own top
    // edge asks Craft's own indicator logic to place it *before* the heading — an actual swap, not a no-op.
    await canvasButton.dragTo(canvasHeading, { targetPosition: { x: 4, y: 2 } });

    await page.getByTestId('tab-layers').click();
    const rows = page.getByTestId('layers-panel').getByRole('treeitem');
    await expect(rows.nth(1)).toContainText('Button');
    await expect(rows.nth(2)).toContainText('Heading');
  });

  test('dragging a Layers-panel row by its grip handle reorders the live tree', async ({ page }) => {
    await signIn(page);
    await openPopupList(page);
    await createCampaign(page, `Layers Drag ${suffix}`);

    await heading(page).click();
    await page.getByTestId('library-item-button').click();
    await page.getByTestId('tab-layers').click();

    const rows = page.getByTestId('layers-panel').getByRole('treeitem');
    const headingRow = rows.nth(1);
    const buttonRow = rows.nth(2);
    await expect(headingRow).toContainText('Heading');
    await expect(buttonRow).toContainText('Button');

    // The grip handle is only in-flow once the row is hovered (CSS `group-hover`) — true in a real browser,
    // unlike the RTL/jsdom suite where visibility isn't enforced; a real pointer hover is required first,
    // exactly as a user would have to find it.
    await buttonRow.hover();
    const handle = buttonRow.locator('[data-testid^="layer-drag-handle-"]');
    await expect(handle).toBeVisible();
    await handle.dragTo(headingRow, { targetPosition: { x: 8, y: 2 } });

    await expect(rows.nth(1)).toContainText('Button');
    await expect(rows.nth(2)).toContainText('Heading');
  });
});

test.describe('pop-up editor: duplicate + delete, including keyboard shortcuts (Phase 8D.4D)', () => {
  test('Cmd/Ctrl+D duplicates the selected component and Delete removes it from the live tree', async ({ page }) => {
    await signIn(page);
    await openPopupList(page);
    await createCampaign(page, `Dup Delete ${suffix}`);

    await heading(page).click();
    await page.getByTestId('library-item-button').click();
    await page.getByTestId('tab-layers').click();

    const rows = page.getByTestId('layers-panel').getByRole('treeitem');
    const headingRow = rows.nth(1);
    await expect(headingRow).toContainText('Heading');

    // Select the heading (a plain row click, same as any other selection), then duplicate it with the
    // platform's own modifier — macOS runners send Meta, everything else Control; Playwright's modifier
    // keys stay held across `press`'s own key sequence, so "Meta+d" dispatches a single keydown with
    // metaKey set, matching what `PopupEditorShell.tsx`'s `onKeyDown` checks (`e.metaKey || e.ctrlKey`).
    await headingRow.click();
    const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';
    await page.keyboard.press(`${modifier}+d`);
    await expect(rows).toHaveCount(4); // root + heading + its clone + button
    await expect(rows.nth(1)).toContainText('Heading');
    await expect(rows.nth(2)).toContainText('Heading');
    await expect(rows.nth(3)).toContainText('Button');

    // The clone is selected (duplicateNode's own documented behavior) — deleting it with the Delete key
    // removes exactly that row, leaving the original heading and the button in place.
    await page.keyboard.press('Delete');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(1)).toContainText('Heading');
    await expect(rows.nth(2)).toContainText('Button');

    await expect(page.getByTestId('popup-conflict-banner')).toHaveCount(0);
  });

  test('Delete/Backspace while renaming edits the text field instead of deleting the node', async ({ page }) => {
    await signIn(page);
    await openPopupList(page);
    await createCampaign(page, `Dup Delete Guard ${suffix}`);

    await heading(page).click();
    await page.getByTestId('tab-layers').click();

    const rows = page.getByTestId('layers-panel').getByRole('treeitem');
    const headingRow = rows.nth(1);
    await headingRow.hover();
    await headingRow.locator('[data-testid^="layer-label-"]').dblclick();
    const renameInput = page.getByTestId('layers-panel').locator('input[data-testid^="layer-rename-input-"]');
    await expect(renameInput).toBeVisible();
    await renameInput.fill('Hero');
    // Backspace inside the rename input must edit the text, not fall through to `deleteNode` — the one
    // correctness-critical detail the architecture doc calls out for these shortcuts.
    await renameInput.press('Backspace');
    await expect(renameInput).toHaveValue('Her');
    await renameInput.press('Escape');
    await expect(rows).toHaveCount(2); // root + heading — nothing was deleted
  });

  test('duplicating a component via the Properties panel button inserts a sibling clone', async ({ page }) => {
    await signIn(page);
    await openPopupList(page);
    await createCampaign(page, `Dup Properties ${suffix}`);

    await heading(page).click();
    const propertiesPanel = page.getByTestId('properties-panel');
    await expect(propertiesPanel).toBeVisible();
    await propertiesPanel.getByLabel('Duplicate component').click();

    await page.getByTestId('tab-layers').click();
    const rows = page.getByTestId('layers-panel').getByRole('treeitem');
    await expect(rows).toHaveCount(3); // root + original heading + clone
    await expect(rows.nth(1)).toContainText('Heading');
    await expect(rows.nth(2)).toContainText('Heading');
  });
});

test.describe('pop-up editor: undo/redo (Phase 8D.4E)', () => {
  test('the toolbar buttons and the Cmd/Ctrl+Z / Shift+Cmd/Ctrl+Z shortcuts both drive the same Craft.js history', async ({ page }) => {
    await signIn(page);
    await openPopupList(page);
    await createCampaign(page, `Undo Redo ${suffix}`);

    const undoButton = page.getByTestId('toolbar-undo');
    const redoButton = page.getByTestId('toolbar-redo');
    await expect(undoButton).toBeDisabled();
    await expect(redoButton).toBeDisabled();

    await heading(page).click();
    await page.getByTestId('tab-layers').click();
    const rows = page.getByTestId('layers-panel').getByRole('treeitem');
    await expect(rows).toHaveCount(2); // root + heading
    await expect(undoButton).toBeEnabled();
    await expect(redoButton).toBeDisabled();

    // The toolbar button itself.
    await undoButton.click();
    await expect(rows).toHaveCount(1); // root only
    await expect(undoButton).toBeDisabled();
    await expect(redoButton).toBeEnabled();

    // The keyboard shortcut for the same action — same platform-modifier handling as 8D.4D's Cmd/Ctrl+D.
    const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';
    await page.keyboard.press(`${modifier}+Shift+z`);
    await expect(rows).toHaveCount(2);
    await expect(redoButton).toBeDisabled();

    await page.keyboard.press(`${modifier}+z`);
    await expect(rows).toHaveCount(1);
    await expect(undoButton).toBeDisabled();

    await expect(page.getByTestId('popup-conflict-banner')).toHaveCount(0);
  });

  test('a duplicate undoes in a single Undo, and a dragged color-field change collapses into one undo step', async ({ page }) => {
    await signIn(page);
    await openPopupList(page);
    await createCampaign(page, `Undo Grouping ${suffix}`);

    await heading(page).click();
    await page.getByTestId('tab-layers').click();
    const rows = page.getByTestId('layers-panel').getByRole('treeitem');
    const headingRow = rows.nth(1);
    await headingRow.click();

    const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';
    await page.keyboard.press(`${modifier}+d`);
    await expect(rows).toHaveCount(3); // root + original + clone

    await page.keyboard.press(`${modifier}+z`);
    await expect(rows).toHaveCount(2); // one undo, not two — selecting the clone added no history entry

    // Continuous-control grouping: two rapid color-input changes (standing in for the native color picker's
    // own repeated change events during one drag) must collapse into one undo step via history.throttle(300).
    await headingRow.click();
    const colorInput = page.getByTestId('prop-heading-color');
    await setColorInputValue(page, 'prop-heading-color', '#ff0000');
    await setColorInputValue(page, 'prop-heading-color', '#00ff00');
    await expect(page.getByTestId('toolbar-undo')).toBeEnabled();

    await page.keyboard.press(`${modifier}+z`);
    // Back to the pre-color state in one undo — not stuck at the first tick's color.
    await expect(colorInput).toHaveValue('#000000'); // ColorPropertyField's own fallback for "no value set"

    await expect(page.getByTestId('popup-conflict-banner')).toHaveCount(0);
  });
});

/**
 * Phase 8D.4F (architecture doc §2): the three state systems — local undo history, the acknowledged
 * server draft revision (`ackRef`), and the live Craft tree the dirty-check diffs against — are
 * independent clocks that 8D.4A-E's structural actions (move/delete/duplicate) and 8D.4E's undo/redo
 * must not entangle. These are regression tests for that independence, not new persistence code: no
 * save/dirty/conflict logic changes in this checkpoint, only coverage proving move/delete/duplicate/undo
 * don't disturb it.
 */
test.describe('pop-up editor: persistence integration with structural edits (Phase 8D.4F)', () => {
  test('undoing a structural edit back to the exact saved baseline clears the dirty flag again', async ({ page }) => {
    await signIn(page);
    await openPopupList(page);
    await createCampaign(page, `Persist Dirty ${suffix}`);

    // Establish a saved baseline: one heading, saved.
    await heading(page).click();
    await page.getByTestId('toolbar-save').click();
    await expect(page.getByTestId('save-status')).toHaveText('Saved');

    // Duplicate it — the live tree now differs from the saved baseline, so it's dirty again.
    await page.getByTestId('tab-layers').click();
    const rows = page.getByTestId('layers-panel').getByRole('treeitem');
    await expect(rows).toHaveCount(2); // root + heading
    await rows.nth(1).click();
    const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';
    await page.keyboard.press(`${modifier}+d`);
    await expect(rows).toHaveCount(3); // root + heading + clone
    await expect(page.getByTestId('save-status')).toHaveText('Unsaved changes');

    // Undo the duplicate — the live tree is byte-for-byte the saved baseline again, so the dirty-check
    // (a structural diff against that baseline, not a "has anything ever changed" flag) must clear.
    await page.keyboard.press(`${modifier}+z`);
    await expect(rows).toHaveCount(2);
    await expect(page.getByTestId('save-status')).toHaveCount(0); // neither "Unsaved changes" nor "Saved" — idle, clean

    // Redo brings the clone — and the dirty state — back.
    await page.keyboard.press(`${modifier}+Shift+z`);
    await expect(rows).toHaveCount(3);
    await expect(page.getByTestId('save-status')).toHaveText('Unsaved changes');

    await page.keyboard.press(`${modifier}+z`);
    await expect(rows).toHaveCount(2);
    await expect(page.getByTestId('save-status')).toHaveCount(0);
    await expect(page.getByTestId('popup-conflict-banner')).toHaveCount(0);
  });

  test("a successful save does not clear Craft's history stack — undo still reaches back past the save point", async ({ page }) => {
    await signIn(page);
    await openPopupList(page);
    await createCampaign(page, `Persist History ${suffix}`);

    await heading(page).click();
    await page.getByTestId('tab-layers').click();
    const rows = page.getByTestId('layers-panel').getByRole('treeitem');
    await expect(rows).toHaveCount(2); // root + heading

    // Save right after the edit — a save is not a history checkpoint; per the architecture doc's named
    // risk (§2), nothing in `onSuccess` may clear or rewrite the undo stack just because a save "feels
    // like" a natural place to reset it.
    await page.getByTestId('toolbar-save').click();
    await expect(page.getByTestId('save-status')).toHaveText('Saved');
    await expect(page.getByTestId('toolbar-undo')).toBeEnabled();

    // Undo still reaches back through the saved edit to the pre-save, empty tree.
    const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';
    await page.keyboard.press(`${modifier}+z`);
    await expect(rows).toHaveCount(1); // root only — the save did not anchor a new "can't undo past here" floor
    await expect(page.getByTestId('toolbar-undo')).toBeDisabled();
    await expect(page.getByTestId('toolbar-redo')).toBeEnabled();

    // The tree is now dirty relative to what was saved (it no longer matches the saved baseline).
    await expect(page.getByTestId('save-status')).toHaveText('Unsaved changes');

    // Saving this new (empty) state succeeds on its own merits — the earlier save's ackRef correctly
    // still describes a revision this session itself produced, so this is not a conflict.
    await page.getByTestId('toolbar-save').click();
    await expect(page.getByTestId('save-status')).toHaveText('Saved');
    await expect(page.getByTestId('popup-conflict-banner')).toHaveCount(0);
  });

  test('a delete-then-undo no-op before saving does not weaken genuine two-session conflict detection', async ({ page, context }) => {
    await signIn(page);
    await openPopupList(page);
    const name = `Persist Conflict ${suffix}`;
    await createCampaign(page, name);

    await heading(page).click();
    await page.getByTestId('toolbar-save').click();
    await expect(page.getByTestId('save-status')).toHaveText('Saved');

    const pageB = await context.newPage();
    await signIn(pageB);
    await openPopupList(pageB);
    await openCampaignByName(pageB, name);

    // Session A: a structural edit (delete) immediately undone — net result is the same document it
    // started with, exercised specifically to prove the undo path doesn't reset or bypass `ackRef`
    // (e.g. by re-reading a stale revision, or skipping the expected-revision check entirely).
    await page.getByTestId('tab-layers').click();
    const rowsA = page.getByTestId('layers-panel').getByRole('treeitem');
    await rowsA.nth(1).click();
    await page.keyboard.press('Delete');
    await expect(rowsA).toHaveCount(1);
    const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';
    await page.keyboard.press(`${modifier}+z`);
    await expect(rowsA).toHaveCount(2);

    // Session B saves first — genuinely advances the draft's revision past what A is still holding.
    await heading(pageB).click();
    await pageB.getByTestId('toolbar-save').click();
    await expect(pageB.getByTestId('save-status')).toHaveText('Saved');

    // Session A's save is still a real conflict — the delete-then-undo round trip left `ackRef` exactly
    // as it was (A never saved in between), so this must be reported, not silently resolved or skipped.
    await page.getByTestId('toolbar-save').click();
    await expect(page.getByTestId('popup-conflict-banner')).toBeVisible();
    await expect(page.getByTestId('save-status')).toHaveText('Save conflict');

    await page.getByTestId('popup-conflict-reload').click();
    await page.getByTestId('popup-conflict-reload-confirm').click();
    await expect(page.getByTestId('popup-conflict-banner')).toHaveCount(0);
    await pageB.close();
  });
});

/**
 * Phase 8D.4G: visual polish, interaction feedback, and an accessibility pass across every control surface
 * 8D.4A-F introduced (Layers tree, drag handles, keyboard shortcuts) — not new editing behavior, so this
 * is one targeted regression test for the one correctness-checkable piece of that pass: the Layers tree's
 * `aria-expanded` now correctly reflects each row's actual expand state, which a real browser's
 * accessibility tree (not just a visual screenshot) is the only way to verify. The focus-ring styling
 * added to every new hover-revealed/toolbar control in this same pass was verified by hand in the browser
 * pane against this exact build (manually tabbing through the Layers panel, Properties panel and toolbar,
 * confirming each control's focus ring renders) — a CSS-only `className` change with no behavior for a
 * Playwright assertion to exercise differently than the existing interaction tests already do.
 */
test.describe('pop-up editor: Layers tree accessibility (Phase 8D.4G)', () => {
  test("aria-expanded reflects each row's real expand state and is absent on leaf rows", async ({ page }) => {
    await signIn(page);
    await openPopupList(page);
    await createCampaign(page, `A11y Expanded ${suffix}`);

    await heading(page).click();
    await page.getByTestId('tab-layers').click();
    const rows = page.getByTestId('layers-panel').getByRole('treeitem');
    const rootRow = rows.nth(0);
    const headingRow = rows.nth(1);

    // The root container now has a child (the heading), so it's an expandable row — expanded by default.
    await expect(rootRow).toHaveAttribute('aria-expanded', 'true');
    // A leaf row (no children) carries no aria-expanded at all, per the WAI-ARIA tree pattern — not
    // "false", which would wrongly claim it's a collapsed parent.
    await expect(headingRow).not.toHaveAttribute('aria-expanded');
    await expect(headingRow).toBeVisible();

    // Collapsing the root hides its child row and flips the attribute to "false".
    await rootRow.getByLabel('Collapse').click();
    await expect(rootRow).toHaveAttribute('aria-expanded', 'false');
    await expect(headingRow).toBeHidden();

    // Expanding it again restores both.
    await rootRow.getByLabel('Expand').click();
    await expect(rootRow).toHaveAttribute('aria-expanded', 'true');
    await expect(headingRow).toBeVisible();
  });
});

test.describe('pop-up editor: step authoring and canvas isolation round-trip through save (Phase 8D.5D/8D.5E)', () => {
  test('adding, isolating, duplicating and deleting steps persists correctly across a fresh page load', async ({ page, context }) => {
    await signIn(page);
    await openPopupList(page);
    const name = `Multi Step ${suffix}`;
    await createCampaign(page, name, 'multi_step');

    const strip = page.getByTestId('step-strip');
    await expect(strip).toBeVisible();
    const tabs = strip.getByRole('tab');
    await expect(tabs).toHaveCount(0); // a brand-new campaign's document has no steps yet (emptyPopupDesignDocument)

    // "Add step" always lands at the campaign root (8D.5D's own acceptance criterion) and auto-activates
    // the new step for the canvas (8D.5E) — put a heading on it while it's the only, active step.
    await strip.getByTestId('step-strip-add').click();
    await expect(tabs).toHaveCount(1);
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
    await heading(page).click();

    // Add a second step — it becomes the new active one, and must start empty: isolation genuinely swaps
    // canvas content per step, it is never an additive overlay of every step at once.
    await strip.getByTestId('step-strip-add').click();
    await expect(tabs).toHaveCount(2);
    // The heading node is still in the DOM (isolation hides via display:none, not removal) — assert
    // hidden, not absent, since toHaveCount(0) would count hidden matches too and pass for the wrong reason.
    await expect(page.getByTestId('editor-canvas').getByText('Heading')).toBeHidden();
    await strip.getByRole('button', { name: 'Step 1', exact: true }).click();
    await expect(page.getByTestId('editor-canvas').getByText('Heading')).toBeVisible();

    // The heading landed inside step 1 specifically, not loose at the campaign root.
    await page.getByTestId('tab-layers').click();
    const rows = page.getByTestId('layers-panel').getByRole('treeitem');
    await expect(rows).toHaveCount(4); // root + step 1 + step 2 (empty) + heading

    // Duplicate step 1 (now 3 steps: step 1, its clone, step 2 — duplicateNode inserts right after the
    // original) and delete step 2, which is now at position 3 and still the empty one — both steps left
    // afterward carry the heading. Reuses 8D.4's own structuralActions.ts/layerReorder.ts unchanged.
    await strip.getByLabel('Duplicate Step 1').click();
    await expect(tabs).toHaveCount(3);
    await strip.getByRole('button', { name: 'Step 3', exact: true }).click(); // move, duplicate and delete stand on the open step
    await strip.getByLabel('Delete Step 3').click();
    await expect(tabs).toHaveCount(2);

    await page.getByTestId('toolbar-save').click();
    await expect(page.getByTestId('save-status')).toHaveText('Saved');

    // A second, freshly signed-in page — a real reload from the server, not this session's live Craft
    // tree — shows exactly what was saved.
    const pageB = await context.newPage();
    await signIn(pageB);
    await openPopupList(pageB);
    await openCampaignByName(pageB, name);
    await expect(pageB.getByTestId('step-strip').getByRole('tab')).toHaveCount(2);
    // Both saved steps carry the heading, but only the default-active (first) one is visible at once.
    await expect(pageB.getByTestId('editor-canvas').getByText('Heading')).toHaveCount(2);
    await expect(pageB.getByTestId('editor-canvas').getByText('Heading').first()).toBeVisible();
  });
});

test.describe('pop-up editor: history and dirty-check integration for responsive overrides (Phase 8D.5G)', () => {
  const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';

  test('switching breakpoints repeatedly never dirties the document or touches history', async ({ page }) => {
    await signIn(page);
    await openPopupList(page);
    await createCampaign(page, `Responsive History Viewport ${suffix}`);

    await heading(page).click();
    await page.getByTestId('toolbar-save').click();
    await expect(page.getByTestId('save-status')).toHaveText('Saved');

    // Switching breakpoints back and forth, with no edits at any of them, must never dirty the doc — the
    // breakpoint selector is pure, component-local view state, never written into the document (§3.5).
    for (const bp of ['tablet', 'mobile', 'desktop', 'tablet', 'desktop'] as const) {
      await page.getByTestId(`responsive-breakpoint-${bp}`).click();
    }
    await expect(page.getByTestId('save-status')).toHaveText('Saved');

    // One undo reaches straight back through every one of those switches to the pre-insert, empty tree —
    // proving none of them added a history entry of its own (no actions.setProp call happens on a mere
    // viewport switch, so Craft's history has nothing to record).
    await page.getByTestId('tab-layers').click();
    const rows = page.getByTestId('layers-panel').getByRole('treeitem');
    await expect(rows).toHaveCount(2); // root + heading
    await page.keyboard.press(`${modifier}+z`);
    await expect(rows).toHaveCount(1); // root only
  });

  test('setting a responsive override undoes/redoes correctly, independent of base props', async ({ page }) => {
    await signIn(page);
    await openPopupList(page);
    await createCampaign(page, `Responsive History Override Undo ${suffix}`);

    await heading(page).click();
    await page.getByTestId('toolbar-save').click();
    await expect(page.getByTestId('save-status')).toHaveText('Saved');

    await page.getByTestId('responsive-breakpoint-tablet').click();
    const fontSize = page.getByTestId('responsive-tablet-fontSize');
    await expect(fontSize).toHaveValue('24'); // what a second-level heading has by itself — no override yet

    await fontSize.fill('30');
    await fontSize.blur();
    await expect(page.getByTestId('save-status')).toHaveText('Unsaved changes');
    await expect(fontSize).toHaveValue('30');

    // Undo reverts exactly the override — same `actions.setProp` mechanism and history grouping as a base
    // prop edit (8D.4E) — so the live tree is byte-for-byte the saved baseline again and the dirty flag
    // clears, the same "structural diff against the baseline, not a has-anything-ever-changed flag" check
    // 8D.4F proved for structural edits.
    await page.keyboard.press(`${modifier}+z`);
    await expect(page.getByTestId('save-status')).toHaveCount(0);
    await expect(fontSize).toHaveValue('24');

    await page.keyboard.press(`${modifier}+Shift+z`);
    await expect(page.getByTestId('save-status')).toHaveText('Unsaved changes');
    await expect(fontSize).toHaveValue('30');
  });

  test('a successful save of a responsive-override edit does not clear history — undo still reaches back past the save point', async ({ page }) => {
    await signIn(page);
    await openPopupList(page);
    await createCampaign(page, `Responsive History Override Save ${suffix}`);

    await heading(page).click();
    await page.getByTestId('toolbar-save').click();
    await expect(page.getByTestId('save-status')).toHaveText('Saved');

    await page.getByTestId('responsive-breakpoint-tablet').click();
    const fontSize = page.getByTestId('responsive-tablet-fontSize');
    await fontSize.fill('30');
    await fontSize.blur();
    await expect(page.getByTestId('save-status')).toHaveText('Unsaved changes');

    // Save right after the override edit — per 8D.4F's own named risk (§2), a save is not a history
    // checkpoint, so nothing may clear or rewrite the undo stack just because a save "feels like" a
    // natural place to reset it.
    await page.getByTestId('toolbar-save').click();
    await expect(page.getByTestId('save-status')).toHaveText('Saved');
    await expect(page.getByTestId('toolbar-undo')).toBeEnabled();

    await page.keyboard.press(`${modifier}+z`);
    await expect(fontSize).toHaveValue('24'); // undo reaches back through the saved override edit
    await expect(page.getByTestId('save-status')).toHaveText('Unsaved changes');

    // Saving this reverted state succeeds on its own merits — the earlier save's ackRef correctly still
    // describes a revision this session itself produced, so this is not a conflict.
    await page.getByTestId('toolbar-save').click();
    await expect(page.getByTestId('save-status')).toHaveText('Saved');
    await expect(page.getByTestId('popup-conflict-banner')).toHaveCount(0);
  });
});

test.describe('pop-up editor: writing text', () => {
  test('text typed just before another layer is clicked is kept, and the canvas can be read on a dark theme', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('theme', 'dark'));
    await page.emulateMedia({ colorScheme: 'dark' });
    await signIn(page);
    await openPopupList(page);
    await page.getByTestId('popup-browse-templates').click();
    await page.getByTestId('template-use-push-optin').click();
    await expect(page.getByTestId('editor-toolbar')).toBeVisible();
    await page.getByTestId('tab-layers').click();
    const layers = page.getByTestId('layers-panel');

    await layers.getByText(/^Heading/).click();
    await page.getByTestId('prop-heading-text').fill('Stay up to date');
    await layers.getByText(/^Text/).click(); // straight on, without leaving the field first
    await expect(page.getByTestId('prop-text-text')).toBeVisible();

    // The colour of the template, not of the app around it.
    const canvas = page.getByTestId('format-canvas');
    await expect(canvas.getByRole('heading', { name: 'Stay up to date' })).toHaveCSS('color', 'rgb(28, 25, 23)');
    await expect(canvas.locator('p').first()).toHaveCSS('color', 'rgb(28, 25, 23)');
    await expect(canvas.getByRole('button', { name: 'Bildirimleri aç' })).toHaveCSS('margin-right', '12px');

    // A pop-up at the bottom of the page is in sight as soon as the preview opens.
    await page.getByTestId('toolbar-preview').click();
    await expect(page.getByTestId('preview-frame')).toBeInViewport({ ratio: 1 });
    await expect(page.frameLocator('[data-testid="preview-frame"]').getByRole('heading', { name: 'Stay up to date' })).toBeInViewport({ ratio: 1 });
  });

  // One test for two things: the server refuses the 31st sign-in of a run ("Too many login attempts").
  test('a background dresses the whole pop-up, and "Preview on site" opens the website itself, not a blank tab', async ({ page, context }) => {
    await context.route(/messign_popup_preview=/, (route) => route.fulfill({ contentType: 'text/html', body: '<h1>The shop</h1>' }));
    await signIn(page);
    await openPopupList(page);
    await createCampaign(page, `Preview ${suffix}`);
    await heading(page).click();
    await page.getByTestId('library-item-button').click();
    await page.getByTestId('tab-layers').click();
    await page.getByTestId('layer-label-ROOT').click();
    await setColorInputValue(page, 'prop-container-background', '#101820');

    const panel = page.getByTestId('format-panel');
    await expect(panel).toHaveCSS('background-color', 'rgb(16, 24, 32)');
    await expect(panel.getByRole('heading')).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(panel.getByRole('button')).toHaveCSS('background-color', 'rgb(255, 255, 255)');

    await page.getByTestId('toolbar-preview').click();
    const popup = page.frameLocator('[data-testid="preview-frame"]').locator('.ms-panel');
    await expect(popup).toHaveCSS('background-color', 'rgb(16, 24, 32)');
    await expect(popup.getByRole('heading')).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(popup.getByRole('button')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await page.keyboard.press('Escape');
    await page.getByTestId('toolbar-save').click();
    await expect(page.getByTestId('save-status')).toHaveText('Saved');
    await page.getByTestId('toolbar-exit').click();
    await page.getByTestId(/^popup-results-open-/).first().click();
    const [tab] = await Promise.all([context.waitForEvent('page'), page.getByTestId('popup-preview-on-site').click()]);
    await expect(tab.getByRole('heading', { name: 'The shop' })).toBeVisible();
    expect(await tab.evaluate(() => window.opener)).toBeNull();

    // A design with a coloured side (ADR-039), as "Write with AI" makes it: the server keeps it, and the canvas and the
    // preview both put the side next to the words on a computer and above them on a phone.
    const id = await page.evaluate(async (name) => {
      const { fetchAPI } = await import('/src/lib/apiCore.ts' as string) as { fetchAPI: (p: string, o?: RequestInit) => Promise<Record<string, unknown>> };
      const { installations } = await fetchAPI('/engage/website/installations') as { installations: Array<{ id: string }> };
      const base = (i: { id: string }) => `/engage/website/installations/${i.id}/popup-campaigns`;
      const lists = await Promise.all(installations.map(async (i) => ({ i, list: (await fetchAPI(base(i))).campaigns as Array<{ name: string }> })));
      const text = (textId: string, type: string, props: object) => ({ id: textId, type, props });
      const side = { id: 'side', type: 'container', props: { background: '#d5001c', backgroundEnd: '#7a0010', color: '#ffffff', padding: 28, align: 'center', vertical: 'center' }, children: [text('offer', 'heading', { text: '%10', level: 3, fontSize: 72, weight: 'heavy' })] };
      const words = { id: 'words', type: 'container', props: { padding: 32 }, children: [text('title', 'heading', { text: 'First order', level: 2, fontSize: 32, weight: 'bold' }), text('go', 'button', { label: 'Shop now', action: { type: 'close' }, fullWidth: true, size: 'large' })] };
      const root = { id: 'root', type: 'container', props: { background: '#0e0e10', color: '#f5f5f5', font: 'condensed', width: 'wide', edgeToEdge: true }, children: [{ id: 'cols', type: 'columns', props: { count: 2, gap: 0, ratio: 'narrow_first', stackOnPhone: true }, children: [side, words] }] };
      return (await fetchAPI(base(lists.find((l) => l.list.some((c) => c.name === name))!.i), { method: 'POST', body: JSON.stringify({ name: `${name} designed`, format: 'centered_modal', designDocument: { schemaVersion: 'popup-v1', root } }) })).id as string;
    }, `Preview ${suffix}`);
    await page.goto('/marketing');
    await openPopupList(page);
    await page.getByTestId(`popup-row-${id}`).click();
    const frame = page.frameLocator('[data-testid="preview-frame"]');
    const sideBySide = async (scope: { getByRole: Page['getByRole'] }): Promise<boolean> => {
      const [offer, title] = await Promise.all(['%10', 'First order'].map((name) => scope.getByRole('heading', { name }).boundingBox()));
      return offer!.x + offer!.width <= title!.x;
    };
    await expect(panel.getByRole('heading', { name: '%10' })).toHaveCSS('font-size', '72px');
    expect(await sideBySide(panel)).toBe(true);
    if (process.env.SETUP_SHOT) await page.screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-designed.png') });
    await page.getByTestId('toolbar-preview').click();
    await expect(frame.getByRole('heading', { name: '%10' })).toHaveCSS('font-size', '72px');
    expect(await sideBySide(frame)).toBe(true);
    await page.getByTestId('preview-viewport-mobile').click();
    await expect.poll(() => sideBySide(frame)).toBe(false);
    if (process.env.SETUP_SHOT) await page.screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-designed-phone.png') });

    // Every part of a pop-up has the same place and size on the canvas as in the preview, which is the website's own
    // renderer. One design with every component, in the formats that look different, on a computer and on a phone.
    const formats = ['centered_modal', 'slide_in', 'floating_notification', 'top_announcement_bar', 'multi_step'];
    const soon = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const ids = await page.evaluate(async ({ name, all, endsAt }) => {
      const { fetchAPI } = await import('/src/lib/apiCore.ts' as string) as { fetchAPI: (p: string, o?: RequestInit) => Promise<Record<string, unknown>> };
      const { installations } = await fetchAPI('/engage/website/installations') as { installations: Array<{ id: string }> };
      const base = (i: { id: string }) => `/engage/website/installations/${i.id}/popup-campaigns`;
      const lists = await Promise.all(installations.map(async (i) => ({ i, list: (await fetchAPI(base(i))).campaigns as Array<{ name: string }> })));
      const url = base(lists.find((l) => l.list.some((c) => c.name === name))!.i);
      const close = { type: 'close' };
      const words = (k: string) => [
        { id: `${k}h1`, type: 'heading', props: { text: 'Yeni kitaplardan ilk siz haberdar olun', level: 2 } },
        { id: `${k}h2`, type: 'heading', props: { text: 'Sized heading that needs two lines', level: 3, fontSize: 24, weight: 'bold', align: 'center' }, responsive: { mobile: { fontSize: 18, align: 'left' } } },
        { id: `${k}t1`, type: 'text', props: { text: 'Plain text without a size.' } },
        { id: `${k}t2`, type: 'text', props: { text: 'Offer', variant: 'badge', background: '#d5001c', color: '#ffffff' } },
        { id: `${k}cd`, type: 'countdown', props: { endsAt, expiredBehavior: 'hide' } },
        { id: `${k}cc`, type: 'coupon_code', props: { code: 'KITAP10', revealLabel: 'Code' } },
        { id: `${k}b1`, type: 'button', props: { label: 'Yes', action: close } },
        { id: `${k}b2`, type: 'button', props: { label: 'No', action: close, style: 'secondary' } },
        { id: `${k}b3`, type: 'button', props: { label: 'Later', action: close, style: 'link' } },
      ];
      const fields = (k: string) => [
        { id: `${k}dv`, type: 'divider', props: {} }, { id: `${k}sp`, type: 'spacer', props: { height: 20 } },
        { id: `${k}fm`, type: 'form', props: { submitAction: { type: 'submit_form' } }, children: [
          { id: `${k}f1`, type: 'input_field', props: { label: 'Ad', name: 'first_name' } }, { id: `${k}f2`, type: 'email_field', props: { label: 'E-posta', name: 'email', placeholder: 'ad@ornek.com' } },
          { id: `${k}f3`, type: 'phone_field', props: { label: 'Telefon', name: 'phone' } }, { id: `${k}f4`, type: 'checkbox', props: { label: 'Kitap önerileri', name: 'tips' } },
          { id: `${k}f5`, type: 'consent_checkbox', props: { label: 'Pazarlama e-postaları almak istiyorum', category: 'website_marketing' } },
          { id: `${k}f6`, type: 'button', props: { label: 'Kaydol', action: { type: 'submit_form' }, fullWidth: true, size: 'large', background: '#0f5132', color: '#ffffff' } },
        ] },
      ];
      const made: Record<string, string> = {};
      for (const format of all) {
        const children = format === 'multi_step'
          ? [{ id: 's1', type: 'step', props: { title: 'One' }, children: words('a') }, { id: 's2', type: 'step', props: { title: 'Two' }, children: fields('b') }]
          : [...words('a'), ...(format.endsWith('_bar') ? [] : fields('b')), { id: 'x', type: 'close_button', props: {} }];
        const root = { id: 'root', type: 'container', props: { background: '#fffaf3', color: '#2b1b12', font: 'elegant', borderRadius: 12, padding: 6 }, children };
        made[format] = (await fetchAPI(url, { method: 'POST', body: JSON.stringify({ name: `Parity ${format}`, format, designDocument: { schemaVersion: 'popup-v1', root } }) })).id as string;
      }
      return made;
    }, { name: `Preview ${suffix}`, all: formats, endsAt: soon });
    /** Every part, measured from the corner of the pop-up, in the pop-up's own pixels (the canvas may be drawn smaller). */
    const measure = (box: Element): Array<{ part: string; x: number; y: number; w: number; h: number }> => {
      const from = box.getBoundingClientRect();
      const scale = from.width / (box as HTMLElement).offsetWidth;
      return [box, ...box.querySelectorAll('[class*="ms-c-"], input, .ms-step-nav')].filter((el) => el.getClientRects().length > 0).map((el) => {
        const r = el.getBoundingClientRect();
        return { part: el.tagName + (/ms-c-\w+/.exec(el.className)?.[0] ?? ''), x: (r.x - from.x) / scale, y: (r.y - from.y) / scale, w: r.width / scale, h: r.height / scale };
      });
    };
    for (const format of formats) {
      await page.goto('/marketing');
      await openPopupList(page);
      await page.getByTestId(`popup-row-${ids[format]}`).click();
      for (const view of ['desktop', 'mobile'] as const) {
        await page.getByTestId(`viewport-${view}`).click();
        const box = page.locator('.ms-canvas .ms-doc');
        const canvas = await page.getByTestId('format-canvas').boundingBox();
        const drawn = await box.boundingBox();
        expect(drawn!.x + drawn!.width, `${format} on ${view} is not cut off`).toBeLessThanOrEqual(canvas!.x + canvas!.width);
        // With steps, the website shows the step without the root around it.
        const here = (await box.evaluate(measure)).filter((p, i) => !(format === 'multi_step' && i === 1));
        if (process.env.SETUP_SHOT) await page.screenshot({ path: process.env.SETUP_SHOT.replace('.png', `-canvas-${format}-${view}.png`) });
        await page.getByTestId('toolbar-preview').click();
        const there = await frame.locator('.ms-panel, .ms-anchored, .ms-bar').evaluate(measure);
        expect(here.map((p) => p.part), `${format} on ${view}`).toEqual(there.map((p) => p.part));
        // A bar is as wide as its page, and the two pages differ, so its parts wrap at another place. The canvas grows with the pop-up, where the website scrolls in it.
        const sameWidth = !(format.endsWith('_bar') && view === 'desktop');
        const off = here.flatMap((p, i) => (['x', 'y', 'w', 'h'] as const).filter((k) => (sameWidth || k === 'h') && !(i === 0 && k === 'h') && Math.abs(p[k] - there[i]![k]) > 1.5)
          .map((k) => `${p.part} ${k}: ${p[k].toFixed(1)} on the canvas, ${there[i]![k].toFixed(1)} on the website`));
        expect.soft(off, `${format} on ${view}`).toEqual([]);
        await page.getByTestId('preview-close').click();
      }
    }
    // What is selected can be seen.
    await page.locator('.ms-canvas .ms-c-text').first().click();
    await expect(page.locator('.ms-canvas [data-ms-selected]')).toHaveCount(1);
    await expect(page.locator('.ms-canvas [data-ms-selected]')).toHaveCSS('outline-style', 'solid');
    if (process.env.SETUP_SHOT) await page.screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-selected.png') });
  });
});
