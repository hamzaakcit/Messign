// Growth Canvas interaction smoke: goal selection (aria-selected exclusivity), channel press state,
// simulate/reset toggle, arrow-key tab movement, console errors and non-local requests. Read-only.
const nm = '/Users/hamzaakcit/messign-workspace/node_modules';
const engines = (process.env.ENGINES || 'chromium').split(',');
const base = process.argv[2];
const L = { en: { goal: 'Choose a goal', sim: 'Simulate purchase', reset: 'Reset scenario' }, tr: { goal: 'Hedef seçin', sim: 'Alışverişi simüle et', reset: 'Senaryoyu sıfırla' } };
const out = [];
for (const name of engines) {
  const { [name]: type } = await import(`${nm}/playwright-core/index.mjs`);
  const b = await type.launch();
  for (const lang of ['en', 'tr']) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const p = await ctx.newPage();
    const errors = []; const external = [];
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    p.on('request', (r) => { const h = new URL(r.url()).hostname; if (h !== '127.0.0.1' && h !== 'localhost') external.push(r.url()); });
    const r = { engine: name, lang, checks: {} };
    try {
      await p.goto(`${base}/growth.html?lang=${lang}`, { waitUntil: 'networkidle' });
      const tl = p.getByRole('tablist', { name: L[lang].goal });
      const tabs = tl.getByRole('tab');
      await tabs.first().waitFor();
      const n = await tabs.count();
      let exclusive = true;
      for (let i = 0; i < n; i++) {
        await tabs.nth(i).click();
        const sel = await tabs.evaluateAll((els) => els.map((e) => e.getAttribute('aria-selected')));
        if (sel.filter((s) => s === 'true').length !== 1 || sel[i] !== 'true') exclusive = false;
      }
      r.checks.goalTabs = n;
      await tabs.nth(0).click();
      r.checks.goalSelectionExclusive = exclusive;
      // Simulate, then the same control must offer reset.
      await p.getByRole('button', { name: L[lang].sim }).click();
      r.checks.simulateShowsReset = (await p.getByRole('button', { name: L[lang].reset }).count()) === 1;
      await p.getByRole('button', { name: L[lang].reset }).click();
      r.checks.resetReturnsToSimulate = (await p.getByRole('button', { name: L[lang].sim }).count()) === 1;
      // A goal change clears completion: simulate again, switch goal, expect simulate label back.
      await p.getByRole('button', { name: L[lang].sim }).click();
      await tabs.nth(2).click();
      r.checks.goalChangeClearsCompletion = (await p.getByRole('button', { name: L[lang].reset }).count()) === 0;
      // Keyboard: focus the selected tab, ArrowRight moves selection.
      const before = await tabs.evaluateAll((els) => els.findIndex((e) => e.getAttribute('aria-selected') === 'true'));
      await tabs.nth(before).focus();
      await p.keyboard.press('ArrowRight');
      const after = await tabs.evaluateAll((els) => els.findIndex((e) => e.getAttribute('aria-selected') === 'true'));
      r.checks.arrowRightMovesSelection = after === (before + 1) % n;
      r.checks.consoleErrors = errors.length;
      r.checks.nonLocalRequests = external.length;
    } catch (e) {
      r.error = String(e).split('\n')[0].slice(0, 240);
    }
    out.push(r);
    await ctx.close();
  }
  await b.close();
}
console.log(JSON.stringify(out, null, 1));
