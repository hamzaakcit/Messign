const { chromium } = await import('/Users/hamzaakcit/messign-workspace/node_modules/playwright-core/index.mjs');
const fs = await import('node:fs');
const sels = JSON.parse(fs.readFileSync('reviewed-base/contrast.json', 'utf8')).filter((x) => !x.pass).map((x) => x.sel);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
await p.goto('http://127.0.0.1:4221/growth.html?lang=en', { waitUntil: 'networkidle' });
const rows = await p.evaluate((sels) => {
  const parse = (c) => c.match(/[\d.]+/g).map(Number);
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, c) => { const [h, l] = [lum(a), lum(c)].sort((x, y) => y - x); return (h + 0.05) / (l + 0.05); };
  return sels.map((s) => {
    const el = document.querySelector(s);
    if (!el) return { s, missing: true };
    const cs = getComputedStyle(el);
    let n = el; let bg = null; let image = false;
    while (n) { const st = getComputedStyle(n); if (st.backgroundImage && st.backgroundImage !== 'none') { image = true; } const c = st.backgroundColor; if (c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') { bg = c; break; } n = n.parentElement; }
    const fg = parse(cs.color); const bgc = bg ? parse(bg) : [255, 255, 255];
    const alpha = fg.length === 4 ? fg[3] : 1;
    const mix = fg.slice(0, 3).map((v, i) => v * alpha + bgc[i] * (1 - alpha));
    return { s, text: el.textContent.trim().slice(0, 28), fontPx: parseFloat(cs.fontSize), ratio: +ratio(mix, bgc.slice(0, 3)).toFixed(2), bgImage: image };
  });
}, sels);
for (const r of rows) console.log(JSON.stringify(r));
await b.close();
