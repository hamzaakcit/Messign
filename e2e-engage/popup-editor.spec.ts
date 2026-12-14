import { readFileSync } from 'fs';
import { expect, test, type Page } from '@playwright/test';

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

async function createCampaign(page: Page, name: string): Promise<void> {
  await page.getByTestId('popup-new').click();
  await page.getByTestId('popup-new-name').fill(name);
  await page.getByTestId('popup-new-create').click();
  await expect(page.getByTestId('editor-toolbar')).toBeVisible();
}

/** Opens a campaign already visible in the list — used by a second tab, which has no local creation state to reuse. */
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
