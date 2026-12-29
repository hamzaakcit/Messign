const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const root = 'file://' + path.join(__dirname, 'index.html');
  const out = path.join(__dirname, 'captures', 'navigation-guard');
  fs.mkdirSync(out, { recursive: true });
  const results = [];
  for (const lang of ['en', 'tr']) for (const width of [1440, 320]) {
    const context = await browser.newContext({ viewport: { width, height: width === 320 ? 844 : 900 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const email = `${root}?mode=dossier&craft=spread&lang=${lang}&state=edit`;
    const journey = `file://${path.join(__dirname, 'journey.html')}?lang=${lang}&state=edit&reset=1`;
    for (const [kind, start, change, targets, field] of [
      ['email', email, async () => page.locator('#use').click(), ['.brand', '.work-nav a:nth-child(2)', width === 320 ? 'footer .sources a:last-child' : '.work-nav a:nth-child(3)', '.work-nav a:first-child'], '#edit-line'],
      ['journey', journey, async () => page.locator('input[value="48"]').check(), ['.brand', '.work-nav a:first-child', '.journey-sources .customer-record'], '.journey-preview .wait-value']
    ]) {
      for (const target of targets) {
        await page.goto(start);
        await change();
        const initial = await page.locator(field).isVisible() ? await page.locator(field).evaluate(e => e.value ?? e.textContent) : '';
        const trigger = page.locator(target);
        await trigger.click();
        const dialog = page.locator('.leave-dialog');
        if (!await dialog.isVisible() || !await page.locator('#leave-stay').evaluate(e => document.activeElement === e)) throw Error(`${lang}/${width}/${kind}/${target}: unsaved navigation was not interrupted and focused`);
        if (width === 320 && target === '.work-nav a:nth-child(2)' && kind === 'email') await page.screenshot({ path: path.join(out, `${lang}-email-switch-${width}.png`) });
        await page.keyboard.press('Escape');
        if (await dialog.isVisible() || !await trigger.evaluate(e => document.activeElement === e)) throw Error(`${lang}/${width}/${kind}/${target}: Escape did not restore trigger focus`);
        if ((await page.locator(field).evaluate(e => e.value ?? e.textContent)) !== initial) throw Error(`${lang}/${width}/${kind}/${target}: Stay lost the local edit`);
        await trigger.click();
        await page.locator('#leave-discard').click();
        if (page.url().includes('state=edit') && !page.url().includes('inspect=customer')) throw Error(`${lang}/${width}/${kind}/${target}: discard did not navigate`);
        if (target.includes('customer-record') && (!page.url().includes('customer.html') || !await page.locator('.customer-trail').isVisible())) throw Error(`${lang}/${width}: customer record destination did not open`);
        results.push({ lang, width, kind, target, destination: page.url().split('/').at(-1) });
      }
    }
    await context.close();
  }
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 2));
  await browser.close();
  console.log(`${results.length} unsaved-navigation paths passed`);
})().catch(e => { console.error(e); process.exit(1); });
