import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { LOCALE_REGISTRY, publishedLocales } from '@/site/i18n/locales';
import { SITEMAP_CANONICAL_PATHS } from '@/site/i18n/routeMap';

const SITE = 'https://www.messign.com';
const sitemap = readFileSync(resolve(process.cwd(), 'public/sitemap.xml'), 'utf8');
const locs = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), (match) => match[1]);

describe('sitemap consistency', () => {
  it('lists exactly the canonical English content pages', () => {
    expect(locs).toEqual(SITEMAP_CANONICAL_PATHS.map((path) => `${SITE}${path}`));
  });

  it('lists every published locale’s content pages, so adding a locale cannot leave it out of the sitemap', () => {
    for (const entry of publishedLocales(LOCALE_REGISTRY)) {
      const expected = ['/', '/engage', '/developers', '/company'].map((path) => `${SITE}/${entry.segment}${path === '/' ? '/' : path}`);
      for (const url of expected) expect(locs, url).toContain(url);
    }
  });

  it('never lists a noindex page, an authentication page, or a reserved locale page', () => {
    for (const loc of locs) {
      expect(loc).not.toMatch(/not-found|login|signup|\/u\//);
      expect(loc.startsWith(`${SITE}/en/`) || loc === `${SITE}/en`).toBe(true);
    }
  });
});
