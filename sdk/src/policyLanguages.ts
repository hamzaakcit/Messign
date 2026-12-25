import { BANNER_LOCALES, type BannerLocale } from './bannerCopy.js';

/**
 * One published policy can say the same thing in several languages. Its text is then a series of parts, each under a line
 * with only `[tr]` or `[en]`:
 *
 *   [tr]
 *   Seçiminizi saklarız.
 *
 *   [en]
 *   We keep your choice.
 *
 * It is still one text with one version and one hash, so what was published stays provable as a whole; only what the bar
 * shows depends on the language. The admin screen writes this form (`client/src/engage/ConsentPolicyView.tsx`).
 */
export type PolicyParts = Partial<Record<BannerLocale, string>>;

const MARKER = new RegExp(`^\\[(${BANNER_LOCALES.join('|')})\\][ \\t]*\\r?$`, 'm');

/** The parts, or null for a text in no marked language. Anything unclear counts as unmarked, so no word is ever hidden. An unfinished draft can have an empty part. */
export function splitPolicyText(text: string): PolicyParts | null {
  const pieces = text.split(MARKER);
  if (pieces.length < 3 || pieces[0].trim() !== '') return null;
  const parts: PolicyParts = {};
  for (let i = 1; i < pieces.length; i += 2) {
    const locale = pieces[i] as BannerLocale;
    if (parts[locale] !== undefined) return null;
    parts[locale] = pieces[i + 1].trim();
  }
  return parts;
}

export function joinPolicyText(parts: Record<BannerLocale, string>): string {
  return `[tr]\n${parts.tr.trim()}\n\n[en]\n${parts.en.trim()}`;
}

/** What a visitor reads in `locale`, and the language it is in; `lang` is null when nobody said which one it is. */
export function policyTextFor(text: string, locale: BannerLocale): { text: string; lang: BannerLocale | null } {
  const parts = splitPolicyText(text);
  if (!parts) return { text, lang: null };
  for (const lang of [locale, ...BANNER_LOCALES]) {
    const part = parts[lang];
    if (part) return { text: part, lang };
  }
  return { text, lang: null };
}
