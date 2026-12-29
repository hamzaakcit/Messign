import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { LOCALE_REGISTRY, publishedLocales } from '@/site/i18n/locales';
import { SITEMAP_CANONICAL_PATHS } from '@/site/i18n/routeMap';
import { GROWTH_SITEMAP_PATHS } from '@/site/growth/sitemapPaths';

const SITE = 'https://www.messign.com';
const sitemap = readFileSync(resolve(process.cwd(), 'public/sitemap.xml'), 'utf8');
const locs = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), (match) => match[1]);

describe('sitemap consistency', () => {
  it('lists exactly the canonical content pages of every published locale, English first', () => {
    const expected = publishedLocales(LOCALE_REGISTRY).flatMap((entry) =>
      SITEMAP_CANONICAL_PATHS.map((path) => `${SITE}/${entry.segment}${path.slice(3)}`),
    );
    const growth = ['en', 'tr'].flatMap((segment) => GROWTH_SITEMAP_PATHS.map((path) => `${SITE}/${segment}/${path}`));
    expect(locs).toEqual([...expected, ...growth]);
  });

  it('lists each page’s alternates for every published locale, with x-default pointing to English', () => {
    const published = publishedLocales(LOCALE_REGISTRY);
    for (const entry of published) {
      for (const path of SITEMAP_CANONICAL_PATHS) {
        const page = `${SITE}/${entry.segment}${path.slice(3)}`;
        const block = sitemap.slice(sitemap.indexOf(`<loc>${page}</loc>`));
        for (const alt of published) {
          expect(block, `${page} -> ${alt.tag}`).toContain(`hreflang="${alt.tag}" href="${SITE}/${alt.segment}${path.slice(3)}"`);
        }
        expect(block).toContain(`hreflang="x-default" href="${SITE}/en${path.slice(3)}"`);
      }
    }
  });

  it('lists every published locale’s content pages, so adding a locale cannot leave it out of the sitemap', () => {
    for (const entry of publishedLocales(LOCALE_REGISTRY)) {
      const expected = ['/', '/engage', '/developers', '/company'].map((path) => `${SITE}/${entry.segment}${path === '/' ? '/' : path}`);
      for (const url of expected) expect(locs, url).toContain(url);
    }
  });

  it('lists no planned locale', () => {
    for (const entry of LOCALE_REGISTRY.filter((item) => item.status === 'planned')) {
      expect(locs.some((loc) => loc.startsWith(`${SITE}/${entry.segment}/`) || loc === `${SITE}/${entry.segment}`), entry.id).toBe(false);
    }
  });

  it('never lists a noindex page, an authentication page, or a reserved locale page', () => {
    for (const loc of locs) {
      expect(loc).not.toMatch(/not-found|login|signup|\/u\//);
      const inPublishedSpace = publishedLocales(LOCALE_REGISTRY).some((entry) => loc === `${SITE}/${entry.segment}` || loc.startsWith(`${SITE}/${entry.segment}/`));
      expect(inPublishedSpace, loc).toBe(true);
    }
  });
});
