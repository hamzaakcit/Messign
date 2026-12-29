const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const results = [];
  const root = kind => 'file://' + path.join(__dirname, kind === 'email' ? 'index.html' : 'journey.html');
  for (const lang of ['en', 'tr']) for (const kind of ['email', 'journey']) for (const state of ['home', 'edit', 'review']) {
    const context = await browser.newContext({ viewport: { width: 720, height: 450 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    if (kind === 'email') {
      await page.goto(`${root(kind)}?mode=dossier&craft=spread&lang=${lang}&state=${state === 'review' ? 'edit' : state}`);
      if (state === 'review') { await page.locator('#use').click(); await page.locator('#save').click(); }
    } else {
      await page.goto(`${root(kind)}?lang=${lang}&state=home&reset=1`);
      if (state !== 'home') await page.locator('.journey-heading .primary').click();
      if (state === 'review') { await page.locator('input[value="48"]').check(); await page.locator('#save-journey').click(); }
    }
    const measure = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight }));
    if (measure.scrollWidth > measure.width) throw Error(`${kind} ${lang} ${state}: horizontal overflow`);
    if (kind === 'journey' && state === 'home') {
      const box = await page.locator('.journey-heading .primary').boundingBox();
      if (!box || box.y + box.height > 450) throw Error(`${lang}: resume action missed short viewport`);
    }
    results.push({ kind, lang, state, ...measure });
    await context.close();
  }
  for (const lang of ['en', 'tr']) {
    const page = await browser.newPage({ viewport: { width: 320, height: 844 } });
    await page.goto(`${root('journey')}?lang=${lang}&state=edit&reset=1`);
    const session = await page.context().newCDPSession(page);
    for (const value of ['24', '48', '24']) {
      await page.locator(`input[value="${value}"]`).check();
      const tree = await session.send('Accessibility.getFullAXTree');
      const status = tree.nodes.find(node => node.role?.value === 'status' && !node.ignored);
      const text = tree.nodes.find(node => status?.childIds?.includes(node.nodeId))?.name?.value || '';
      const radios = tree.nodes.filter(node => node.role?.value === 'radio' && !node.ignored).map(node => node.name?.value);
      if (status?.properties?.find(p => p.name === 'live')?.value?.value !== 'polite' || !text || radios.length !== 2) throw Error(`${lang} ${value}: accessible status or radio names missing`);
      if (value === '48' && !(lang === 'en' ? text.includes('not saved') : text.includes('kaydedilmedi'))) throw Error(`${lang}: unsaved announcement missing`);
      if (value === '24' && !(lang === 'en' ? text.includes('No unsaved change') : text.includes('değişiklik yok'))) throw Error(`${lang}: original announcement missing`);
      results.push({ kind: 'journey', lang, state: `accessibility-${value}`, status: text, radios });
    }
    await page.close();
  }
  await browser.close();
  fs.mkdirSync(path.join(__dirname, 'captures', 'accessibility-gate'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'captures', 'accessibility-gate', 'results.json'), JSON.stringify(results, null, 2));
  console.log(`${results.length} reflow and accessibility-tree checks passed`);
})().catch(error => { console.error(error); process.exit(1); });
