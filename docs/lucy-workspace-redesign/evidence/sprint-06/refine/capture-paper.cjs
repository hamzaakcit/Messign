/* Temporary Sprint 06 visual evidence capture. No production routes or providers. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('@playwright/test');

const source = path.join(__dirname, 'prototype.html');
const out = path.join(process.cwd(), 'paper-visual-evidence');
fs.mkdirSync(out, { recursive: true });
const records = [];

async function capture(browser, item) {
  const context = await browser.newContext({
    viewport: { width: item.width, height: item.height },
    deviceScaleFactor: item.dpr || 1,
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  const url = pathToFileURL(source);
  url.search = new URLSearchParams({ dir: 'desk', lang: item.lang, state: item.state || 'home', ...item.params }).toString();
  await page.goto(url.href, { waitUntil: 'load' });
  await page.evaluate(() => Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 6000))]));
  await page.locator('.desk-home, .desk-edit, .desk-review').first().waitFor();
  await page.screenshot({ path: path.join(out, item.name + '.png'), fullPage: !!item.fullPage });
  const metric = await page.evaluate(() => {
    const box = (selector) => {
      const node = document.querySelector(selector);
      if (!node || getComputedStyle(node).display === 'none') return null;
      const r = node.getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), text: (node.textContent || '').trim().slice(0, 180) };
    };
    return {
      innerWidth, innerHeight, scrollWidth: document.documentElement.scrollWidth,
      selectedLine: box('.desk-home .mail-block.is-selected[data-block="body"], .desk-edit .mail-block.is-selected[data-block="body"]'),
      selectedButton: box('.desk-home .mail-block.is-selected[data-block="cta"]'),
      question: box('.desk-home .lucy-compact .lucy-reason'),
      bouquet: box('.desk-home .lucy-compact .outcomes section:first-child'),
      bouquetReview: box('.desk-home .lucy-compact [data-go="review-bouquet"]'),
      collectionReview: box('.desk-home .lucy-compact [data-go="review-collection"]'),
      editor: box('.desk-edit-body'),
      footer: box('.desk-ledger'),
      annotationDelta: (() => {
        const line = document.querySelector('.desk-home .mail-block.is-selected');
        const note = document.querySelector('.desk-home .workbench .lucy');
        if (!document.body.classList.contains('craft-folio') || !line || !note || innerWidth <= 1100) return null;
        const lineRect = line.getBoundingClientRect();
        const noteRect = note.getBoundingClientRect();
        const connection = Number.parseFloat(note.style.getPropertyValue('--connection-y'));
        return Math.round(lineRect.top + lineRect.height / 2 - noteRect.top - connection);
      })(),
    };
  });
  records.push({ name: item.name, source: process.env.SOURCE_SHA || 'local', ...metric });
  await context.close();
}

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--allow-file-access-from-files'] });
  try {
    const list = [];
    for (const lang of ['en', 'tr']) {
      for (const width of [1440, 390, 320]) list.push({ name: `home-${lang}-${width}`, lang, width, height: width === 1440 ? 900 : 844 });
      list.push({ name: `home-${lang}-390-full`, lang, width: 390, height: 844, fullPage: true });
      list.push({ name: `plain-${lang}-390`, lang, width: 390, height: 844, params: { plain: '1' } });
      list.push({ name: `bouquet-${lang}-390`, lang, width: 390, height: 844, state: 'selected', params: { answer: 'bouquet', block: 'body' } });
      list.push({ name: `collection-${lang}-390`, lang, width: 390, height: 844, state: 'selected', params: { answer: 'collection', block: 'cta' } });
      list.push({ name: `edit-${lang}-1440`, lang, width: 1440, height: 900, state: 'copy', params: { answer: 'bouquet', block: 'body', copy: 'tight' } });
      // 720x450 CSS pixels approximates a 1440x900 browser at 200% zoom; it is not a native zoom claim.
      list.push({ name: `zoom-equivalent-${lang}`, lang, width: 720, height: 450, dpr: 2 });
      list.push({ name: `zoom-equivalent-${lang}-full`, lang, width: 720, height: 450, dpr: 2, fullPage: true });
      list.push({ name: `zoom-selected-${lang}`, lang, width: 720, height: 450, dpr: 2, state: 'selected', params: { answer: 'bouquet', block: 'body' } });
      list.push({ name: `zoom-selected-${lang}-full`, lang, width: 720, height: 450, dpr: 2, state: 'selected', params: { answer: 'bouquet', block: 'body' }, fullPage: true });
      for (const width of [1440, 390, 320]) list.push({ name: `folio-home-${lang}-${width}`, lang, width, height: width === 1440 ? 900 : 844, params: { craft: 'folio' } });
      for (const width of [1440, 390]) list.push({ name: `folio-plain-${lang}-${width}`, lang, width, height: width === 1440 ? 900 : 844, params: { craft: 'folio', plain: '1' } });
      list.push({ name: `folio-edit-${lang}-1440`, lang, width: 1440, height: 900, state: 'copy', params: { craft: 'folio', answer: 'bouquet', block: 'body', copy: 'tight' } });
      list.push({ name: `folio-review-${lang}-1440`, lang, width: 1440, height: 900, state: 'review', params: { craft: 'folio', role: 'reviewer' } });
    }
    for (const item of list) await capture(browser, item);

    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const url = pathToFileURL(source);
    url.search = 'dir=desk&lang=en&state=home';
    await page.goto(url.href);
    const original = 'Returning customers can explore the winter selection through Sunday.';
    const suggestion = 'Returning customers can shop the winter bouquet through Sunday.';
    assert.ok((await page.locator('.desk-home .mail-block[data-block="body"]').innerText()).includes(original));
    await page.locator('.lucy-compact [data-go="review-bouquet"]').click();
    assert.ok((await page.locator('.desk-edit .mail-block[data-block="body"]').innerText()).includes(original));
    assert.ok((await page.locator('.desk-edit').innerText()).includes(suggestion));
    await page.locator('.desk-edit [data-go="use-bouquet"]').last().click();
    assert.ok((await page.locator('.desk-edit .mail-block[data-block="body"]').innerText()).includes(suggestion));
    assert.ok((await page.locator('.desk-edit').innerText()).includes('Unsaved changes'));
    await page.locator('.desk-edit [data-go="saved"]').click();
    assert.ok(!(await page.locator('.desk-edit').innerText()).includes('Unsaved changes'));
    records.push({ name: 'interaction-en-390', reviewDidNotApply: true, useDidNotSave: true, saveClearedUnsaved: true });
    await context.close();

    const keyboard = await browser.newContext({ viewport: { width: 320, height: 480 }, reducedMotion: 'reduce' });
    const keyboardPage = await keyboard.newPage();
    const keyboardUrl = pathToFileURL(source);
    keyboardUrl.search = 'dir=desk&lang=tr&state=copy&answer=bouquet&block=body&copy=tight';
    await keyboardPage.goto(keyboardUrl.href);
    await keyboardPage.locator('#active-edit').focus();
    await keyboardPage.screenshot({ path: path.join(out, 'keyboard-simulated-tr-320.png') });
    const keyboardMetric = await keyboardPage.evaluate(() => {
      const selectors = ['.desk-edit .mail-block.is-selected', '.edit-label', '#active-edit', '.editor-actions'];
      return selectors.map(selector => {
        const rect = document.querySelector(selector).getBoundingClientRect();
        return { selector, top: Math.round(rect.top), bottom: Math.round(rect.bottom) };
      });
    });
    records.push({ name: 'keyboard-simulated-tr-320', source: process.env.SOURCE_SHA || 'local', viewport: '320x480, not a physical keyboard', elements: keyboardMetric });
    await keyboard.close();
    fs.writeFileSync(path.join(out, 'measurements.json'), JSON.stringify(records, null, 2));
    console.log(`Captured ${list.length} views and interaction/keyboard simulations into ${out}`);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
