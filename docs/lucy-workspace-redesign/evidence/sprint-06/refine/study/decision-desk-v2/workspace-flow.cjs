const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const out = path.join(__dirname, 'captures', 'workspace-flow');
  fs.mkdirSync(out, { recursive: true });
  const observations = [];
  const root = 'file://' + path.join(__dirname, 'index.html');
  for (const lang of ['en', 'tr']) for (const width of [1440, 320]) {
    const viewport = width === 320 ? 'mobile' : 'desktop';
    const context = await browser.newContext({ viewport: { width, height: width === 320 ? 844 : 900 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const check = async state => {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      if (overflow) throw Error(`${lang} ${viewport} ${state}: overflow`);
      observations.push({ lang, viewport, state, url: page.url().split('/').at(-1), overflow });
    };
    await page.goto(`${root}?mode=dossier&craft=spread&lang=${lang}&state=home`);
    await page.evaluate(() => { sessionStorage.removeItem('lucy-study-choice'); sessionStorage.removeItem('lucy-study-line'); sessionStorage.removeItem('lucy-study-saved'); sessionStorage.removeItem('lucy-journey-study-v2'); });
    await page.reload();
    await check('email-home');
    const nav = page.locator('.work-nav');
    if (await nav.locator('a:visible').count() !== 2) throw Error(`${lang} ${viewport}: work navigation is not available`);
    await nav.locator('a').nth(1).click();
    if (!page.url().includes('journey.html') || !page.url().includes(`lang=${lang}`)) throw Error(`${lang}: journey switch failed`);
    await check('journey-home');
    await (width === 320 ? page.locator('.journey-sources .customer-record') : page.locator('.work-nav a').nth(2)).click();
    if (!page.url().includes('inspect=customer') || !await page.locator('.inspector').isVisible()) throw Error(`${lang}: customer record did not open from journey`);
    await page.keyboard.press('Escape');
    if (await page.locator('.inspector').isVisible()) throw Error(`${lang}: customer record did not close`);
    await page.locator('.task .primary').click();
    await page.locator('#use').click();
    if (await page.locator('#save').isDisabled()) throw Error(`${lang}: email choice not unsaved`);
    await check('email-edit');
    await page.locator('#save').click();
    if (!page.url().includes('state=review')) throw Error(`${lang}: saved email did not reach review`);
    await check('email-review');
    await page.locator('.brand').click();
    if (!page.url().includes('state=home') || !(await page.locator('.task .primary').getAttribute('href')).includes('state=review')) throw Error(`${lang}: saved Home reopens edit rather than review`);
    await check('email-saved-home');
    await page.locator('.work-nav a').nth(1).click();
    await page.locator('.journey-heading .primary').click();
    await page.locator('input[value="48"]').check();
    await page.locator('#save-journey').click();
    if (!page.url().includes('state=review')) throw Error(`${lang}: journey review missing`);
    await check('journey-review');
    await page.locator('.work-nav a').first().click();
    if (!page.url().includes('index.html') || !page.url().includes(`lang=${lang}`)) throw Error(`${lang}: email return failed`);
    await check('email-return');
    await page.screenshot({ path: path.join(out, `return-${lang}-${viewport}.png`), fullPage: width === 320 });
    await context.close();
  }
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(observations, null, 2));
  await browser.close();
  console.log(`${observations.length} cross-work states passed`);
})().catch(error => { console.error(error); process.exit(1); });
