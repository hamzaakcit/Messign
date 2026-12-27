const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const root = 'file://' + path.join(__dirname, 'journey.html');
  let checked = 0;
  for (const lang of ['en', 'tr']) for (const [width, height] of [[1440, 900], [390, 844], [320, 844], [720, 450]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    await page.goto(`${root}?lang=${lang}&state=home`);
    const route = page.locator('.journey-work .route-track');
    if (await route.evaluate(e => e.tagName !== 'OL' || e.children.length !== 5 || e.getAttribute('role') !== 'list')) throw Error(`${lang} ${width}: ordered journey missing`);
    const ax = await page.context().newCDPSession(page);
    const tree = await ax.send('Accessibility.getFullAXTree');
    const roles = tree.nodes.map(n => n.role?.value);
    if (!roles.includes('list') || roles.filter(x => x === 'listitem').length < 5) throw Error(`${lang} ${width}: ordered journey absent from accessibility tree`);
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw Error(`${lang} ${width}: horizontal overflow`);
    if (height === 844) {
      const box = await page.locator('.journey-lucy .lucy-action').boundingBox();
      if (!box || box.y + box.height > height) throw Error(`${lang} ${width}: decision action below first viewport`);
    }
    await page.locator('.journey-lucy .lucy-action').focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(/state=edit/);
    if (!await page.locator('.route-ledger').count()) throw Error(`${lang} ${width}: route composition lost on edit`);
    await page.locator('input[value="48"]').check();
    if (await page.locator('#save-journey').isDisabled()) throw Error(`${lang} ${width}: draft cannot be saved`);
    await page.locator('#save-journey').click();
    await page.waitForURL(/state=review/);
    if (await page.locator('.journey-review .approval button:not([disabled])').count()) throw Error(`${lang} ${width}: approval or activation enabled`);
    await page.locator('.work-nav a').first().click();
    await page.waitForURL(/index.html/);
    await page.locator('.work-nav a').nth(1).click();
    await page.waitForURL(/journey.html/);
    if (!await page.locator('.route-ledger').count()) throw Error(`${lang} ${width}: route composition lost across work`);
    await page.close();
    checked++;
  }
  await browser.close();
  console.log(`${checked} keyboard, state, and accessibility-tree journeys passed`);
})().catch(error => { console.error(error); process.exit(1); });
