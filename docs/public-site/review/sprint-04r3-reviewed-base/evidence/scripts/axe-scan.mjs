// Runs axe-core 4.11.1 against the gallery in EN/TR at desktop and mobile. Writes nothing into the repo.
import { readFileSync, writeFileSync } from 'node:fs';
const nm = '/Users/hamzaakcit/messign-workspace/node_modules';
const { chromium } = await import(`${nm}/playwright-core/index.mjs`);
const axeSource = readFileSync(`${nm}/axe-core/axe.min.js`, 'utf8');
const [base, outFile] = process.argv.slice(2);
const b = await chromium.launch();
const rows = [];
for (const lang of ['en', 'tr']) {
  for (const [name, w, mobile] of [['desktop-1440', 1440, false], ['mobile-390', 390, true]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 }, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce' });
    const p = await ctx.newPage();
    await p.goto(`${base}/growth.html?lang=${lang}`, { waitUntil: 'networkidle' });
    await p.addScriptTag({ content: axeSource });
    const res = await p.evaluate(async () => {
      const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } });
      return {
        violations: r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, help: v.help, sample: v.nodes[0]?.target?.join(' ') })),
        passes: r.passes.length, incomplete: r.incomplete.length,
      };
    });
    rows.push({ lang, viewport: name, ...res });
    await ctx.close();
  }
}
await b.close();
writeFileSync(outFile, JSON.stringify(rows, null, 2));
for (const r of rows) console.log(`${r.lang} ${r.viewport}: violations=${r.violations.length} passes=${r.passes} incomplete=${r.incomplete}`, r.violations.map((v) => `${v.id}(${v.impact},${v.nodes})`).join(' '));
