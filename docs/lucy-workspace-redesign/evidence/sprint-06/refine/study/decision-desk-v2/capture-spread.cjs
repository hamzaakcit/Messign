const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  const root = 'file://' + path.join(__dirname, 'index.html');
  const out = path.join(__dirname, 'captures', 'spread');
  fs.mkdirSync(out, { recursive: true });
  const metrics = [];
  {
    const page = await browser.newPage();
    await page.goto(`${root}?mode=dossier&craft=spread&lang=en&state=review`);
    if (!page.url().includes('state=home') || !await page.locator('.home-grid').count()) {
      throw Error('A direct review URL invented a saved version');
    }
    await page.close();
  }
  for (const lang of ['en', 'tr']) {
    for (const [width, height, label] of [[1440, 900, 'desktop'], [1280, 800, 'wide'], [768, 1024, 'tablet-tall'], [768, 900, 'tablet'], [390, 844, 'mobile'], [320, 844, 'narrow']]) {
      for (const state of ['home', 'edit', 'review']) {
        const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
        if (state === 'review') {
          await page.goto(`${root}?mode=dossier&craft=spread&lang=${lang}&state=edit`);
          await page.locator('#use').click();
          await page.locator('#save').click();
          await page.waitForURL(/state=review/);
          const changed = lang === 'en' ? 'Your saved pieces are here' : 'Kaydettiğiniz parçalar, siz';
          if (!((await page.locator('.diff>div+div').innerText()).includes(changed))) throw Error(`${lang}-${label}: saved version absent in review`);
        } else {
          await page.goto(`${root}?mode=dossier&craft=spread&lang=${lang}&state=${state}`);
        }
        await page.evaluate(() => document.fonts.ready);
        if (state === 'edit') {
          await page.locator('#use').click();
          if (await page.locator('#save').isDisabled()) throw Error(`${lang}-${label}: unsaved change cannot be saved`);
          const editedLine = await page.locator('#edit-line').inputValue();
          if ((await page.locator('.flow-right .email-selected').innerText()) !== editedLine) throw Error(`${lang}-${label}: artifact preview did not follow edit`);
          if (width >= 1001) {
            const view = await page.evaluate(() => ({ preview: document.querySelector('.flow-right .email-selected').getBoundingClientRect().bottom, repeatedNote: !!document.querySelector('.flow-right .lucy-edit') }));
            if (view.preview > height || view.repeatedNote) throw Error(`${lang}-${label}: edited artifact is not composed in the first viewport without repeated advice`);
          }
          await page.locator('.flow-head .back').click();
          if (!await page.locator('.leave-dialog').isVisible()) throw Error(`${lang}-${label}: unsaved exit missing`);
          await page.keyboard.press('Escape');
          if (await page.locator('.leave-dialog').isVisible()) throw Error(`${lang}-${label}: Escape failed`);
        }
        const m = await page.evaluate(() => {
          const rect = s => { const e = document.querySelector(s); if (!e || getComputedStyle(e).display === 'none') return null; const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; };
          return { overflow: document.documentElement.scrollWidth > innerWidth, task: rect('.task'), selectedLine: rect(innerWidth <= 760 ? '.mobile-focus .focus-current p' : '.preview-wrap .email-selected'), decision: rect(innerWidth <= 760 ? '.mobile-focus .focus-decision strong' : '.home-grid>.lucy .lucy-proposal'), action: rect(innerWidth <= 760 ? '.mobile-focus .focus-decision a' : '.task .primary'), fullDraftOpen: document.querySelector('.full-draft')?.open ?? null, bodyHeight: document.body.scrollHeight };
        });
        if (m.overflow) throw Error(`${lang}-${label}-${state}: horizontal overflow`);
        if (state === 'review') {
          const controlReasons = await page.locator('.approval>div p').allInnerTexts();
          if (controlReasons.length !== 3 || new Set(controlReasons).size !== 3 || await page.locator('.approval button:not([disabled])').count()) throw Error(`${lang}-${label}: review controls or their distinct blockers are wrong`);
          const order = await page.evaluate(() => ({ diff: document.querySelector('.review-main .diff').getBoundingClientRect().top, journey: document.querySelector('.review-main>.related-journey').getBoundingClientRect().top }));
          if (order.diff >= order.journey) throw Error(`${lang}-${label}: version comparison does not lead review`);
          const related = page.locator('.related-journey');
          if (await related.evaluate(e => e.open)) throw Error(`${lang}-${label}: related journey obscures the review by default`);
          await related.locator('summary').focus();
          await page.keyboard.press('Enter');
          if (!await related.evaluate(e => e.open) || !await related.locator('[data-inspect="journey"]').isVisible()) throw Error(`${lang}-${label}: journey detail cannot be opened by keyboard`);
          await page.keyboard.press('Enter');
          if (await related.evaluate(e => e.open)) throw Error(`${lang}-${label}: journey detail cannot be closed by keyboard`);
        }
        if (state === 'home' && width <= 390) {
          // The selected copy and exact proposal must be visible before opening the full email.
          if (!m.selectedLine || m.selectedLine.bottom > height || !m.decision || m.decision.bottom > height || !m.action || m.action.bottom > height) throw Error(`${lang}-${label}: selected copy or decision below first viewport ${JSON.stringify(m)}`);
        }
        if (state === 'home') {
          if (m.fullDraftOpen !== (width > 760)) throw Error(`${lang}-${label}: unexpected full email disclosure state`);
          const summary = page.locator('.full-draft>summary');
          if (width <= 760) {
            if (!await summary.isVisible() || await page.locator('.preview-wrap .email-selected').isVisible()) throw Error(`${lang}-${label}: collapsed artifact is not hidden`);
          } else if (await summary.isVisible() || !await page.locator('.preview-wrap .email-selected').isVisible()) {
            throw Error(`${lang}-${label}: desktop artifact is not visible`);
          }
        }
        const name = `spread-${lang}-${state}-${label}.png`;
        await page.screenshot({ path: path.join(out, name), fullPage: width <= 390 });
        metrics.push({ name, ...m });
        if (state === 'home' && width <= 390) {
          await page.locator('.full-draft>summary').focus();
          await page.keyboard.press('Enter');
          if (!await page.locator('.preview-wrap .email-selected').isVisible()) throw Error(`${lang}-${label}: keyboard cannot open full email`);
          await page.screenshot({ path: path.join(out, `spread-${lang}-full-email-${label}.png`), fullPage: true });
          await page.keyboard.press('Enter');
          if (await page.locator('.preview-wrap .email-selected').isVisible()) throw Error(`${lang}-${label}: keyboard cannot close full email`);
        }
        if (state === 'review') {
          await page.goto(`${root}?mode=dossier&craft=spread&lang=${lang}&state=home`);
          await page.evaluate(() => document.fonts.ready);
          const expected = lang === 'en' ? 'Draft v2 saved.' : 'Taslak s2 kayıtlı.';
          if (!(await page.locator('.home-grid>.lucy').innerText()).includes(expected)) throw Error(`${lang}-${label}: saved home has stale advice`);
          await page.screenshot({ path: path.join(out, `spread-${lang}-saved-home-${label}.png`), fullPage: width <= 390 });
        }
        await page.close();
      }
      if (label === 'desktop' || label === 'mobile') {
        const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
        await page.goto(`${root}?mode=dossier&craft=spread&lang=${lang}&state=home&plain=1`);
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: path.join(out, `spread-${lang}-plain-${label}.png`), fullPage: width <= 390 });
        await page.close();
      }
    }
  }
  for (const lang of ['en', 'tr']) {
    const page = await browser.newPage({ viewport: { width: 720, height: 450 }, reducedMotion: 'reduce' });
    await page.goto(`${root}?mode=dossier&craft=spread&lang=${lang}&state=home`);
    await page.evaluate(() => document.fonts.ready);
    const box = await page.locator('.focus-current p').boundingBox();
    if (!box || box.y + box.height > 450 || await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) {
      throw Error(`${lang}: selected line not visible in short reflow`);
    }
    await page.screenshot({ path: path.join(out, `spread-${lang}-home-720x450.png`) });
    await page.close();
  }
  fs.writeFileSync(path.join(out, 'metrics.json'), JSON.stringify(metrics, null, 2));
  await browser.close();
  console.log(`Captured ${metrics.length} states`);
})().catch(e => { console.error(e); process.exit(1); });
