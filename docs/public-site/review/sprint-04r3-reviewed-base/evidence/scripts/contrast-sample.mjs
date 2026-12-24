// Samples background pixels behind each axe "incomplete" color-contrast node (text hidden), computes WCAG ratio
// against the rendered text color using the 5th-percentile contrast (conservative: the worst-case background pixels).
const nm = '/Users/hamzaakcit/messign-workspace/node_modules';
const { chromium } = await import(`${nm}/playwright-core/index.mjs`);
const src = (await import('node:fs')).readFileSync(`${nm}/axe-core/axe.min.js`, 'utf8');
const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const parse = (s) => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', deviceScaleFactor: 1 });
await p.goto(process.argv[2] || 'http://127.0.0.1:4221/growth.html?lang=en', { waitUntil: 'networkidle' });
await p.addScriptTag({ content: src });
const nodes = await p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast'] } })).incomplete[0].nodes.map((n) => n.target[0]));
const results = [];
for (const sel of nodes) {
  const loc = p.locator(sel).first();
  if (!(await loc.count())) continue;
  await loc.scrollIntoViewIfNeeded();
  const meta = await loc.evaluate((el) => {
    const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
    return { color: cs.color, fontSize: parseFloat(cs.fontSize), weight: parseInt(cs.fontWeight, 10), x: r.left, y: r.top, w: r.width, h: r.height, text: el.textContent.trim().slice(0, 36) };
  });
  // Hide text on this element only, capture, restore.
  await loc.evaluate((el) => { el.dataset.prevColor = el.style.color; el.style.color = 'transparent'; el.style.textShadow = 'none'; });
  const buf = await p.screenshot({ clip: { x: Math.max(0, meta.x), y: Math.max(0, meta.y), width: Math.max(1, Math.min(meta.w, 1440 - meta.x)), height: Math.max(1, meta.h) } });
  await loc.evaluate((el) => { el.style.color = el.dataset.prevColor; el.style.textShadow = ''; });
  const fg = parse(meta.color);
  const rs = await p.evaluate(async ({ data, fg }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    const lum = (r, g, b) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const L1 = lum(...fg);
    const out = [];
    for (let i = 0; i < px.length; i += 4) { const L2 = lum(px[i], px[i + 1], px[i + 2]); const hi = Math.max(L1, L2), lo = Math.min(L1, L2); out.push((hi + 0.05) / (lo + 0.05)); }
    out.sort((a, b) => a - b); return out;
  }, { data: buf.toString('base64'), fg });
  const worst = rs[Math.floor(rs.length * 0.05)];
  const large = meta.fontSize >= 24 || (meta.fontSize >= 18.66 && meta.weight >= 700);
  results.push({ sel: sel.slice(0, 70), text: meta.text, fontPx: +meta.fontSize.toFixed(1), weight: meta.weight, required: large ? 3 : 4.5, minRatio5pct: +worst.toFixed(2), medianRatio: +rs[Math.floor(rs.length / 2)].toFixed(2), pass: worst >= (large ? 3 : 4.5) });
}
console.log(JSON.stringify(results, null, 1));
await b.close();
