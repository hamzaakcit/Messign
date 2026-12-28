import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const client = resolve(__dirname, '../../..');
const html = readFileSync(resolve(client, 'index.html'), 'utf8');
const href = (rel: string) => new RegExp(`<link rel="${rel}"[^>]* href="([^"]+)"`).exec(html)?.[1] ?? '';
const file = (path: string) => resolve(client, 'public', path.slice(1));
/** Width and height as a PNG file states them. */
const size = (path: string) => { const png = readFileSync(file(path)); return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`; };

// A missing file does not show: the host answers every unknown address with the page itself.
describe('Messign on a home screen', () => {
  it('has a short name, and an icon that exists for the browser tab and the iPhone', () => {
    expect(html).toContain('<meta name="apple-mobile-web-app-title" content="Messign" />');
    expect(existsSync(file(href('icon')))).toBe(true);
    expect(size(href('apple-touch-icon'))).toBe('180x180');
  });

  it('is an app by its manifest, which iOS 16.4 to 18 needs for notifications, with icons of the size it states', () => {
    const manifest = JSON.parse(readFileSync(file(href('manifest')), 'utf8')) as Record<string, unknown> & { icons: Array<{ src: string; sizes: string }> };
    expect(manifest).toMatchObject({ short_name: 'Messign', display: 'standalone', scope: '/' });
    expect(manifest).not.toHaveProperty('start_url'); // the icon opens the page it was made on, so in the visitor's language
    for (const icon of manifest.icons) expect(size(icon.src)).toBe(icon.sizes);
  });
});
