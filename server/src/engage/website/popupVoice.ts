import type { PoolClient } from 'pg';
import { wordProblems } from './aiWriting.js';

/**
 * How a shop writes (PX-15, ADR-060): headlines and sentences of the pop-ups that a person published on this website
 * before. They show the model a tone and nothing else. A line with an offer, a date or a code in it never gets that far,
 * so an old promise cannot turn up in a new pop-up; the check for invented numbers compares with the new brief alone.
 *
 * Only the words of a design are read, for one website of one tenant. No visitor, answer or result is.
 */

const RECENT_VERSIONS = 15;
const MAX_LINES = 8;
const MAX_LENGTH = 160;

/** Numbers in words, and what is only true for one offer: free things, codes, months and "until". */
const OF_ONE_OFFER = new Set([
  ...'iki üç dört beş altı yedi sekiz dokuz yirmi otuz kırk elli altmış yetmiş seksen doksan yüz bin yarı yarım yarısı çift'.split(' '),
  ...'ocak şubat mart nisan haziran temmuz ağustos eylül ekim kasım aralık bugün yarın kadar'.split(' '),
  ...'two three four five six seven eight nine ten fifteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand half double percent'.split(' '),
  ...'january february march april june july august september october november december today tomorrow tonight until free'.split(' '),
]);
/** Turkish adds endings, so these count from the start of a word: "yüzde", "kodunuz", "ücretsizdir", "mayısa". */
const STEMS = /^(yüzde|yirmi|otuz|kırk|elli|altmış|yetmiş|seksen|doksan|kod|kupon|bedava|ücretsiz|mayıs|code|coupon|voucher)/u;
/** "On" is ten in Turkish and a small word in English, so it counts only where something is counted with it. */
const TEN = /(?<!\p{L})on (bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|gün|saat|dakika|hafta|ay|lira|tl|kişi|ürün|sipariş)/u;

/** Whether a line belongs to one offer and may not show the model a tone. */
export function carriesAnOffer(line: string): boolean {
  if (/\d|%|₺|€|\$/.test(line)) return true;
  if (TEN.test(line.toLocaleLowerCase('tr'))) return true;
  // Both ways, because "I" is "ı" in Turkish and "i" in English.
  const words = [...line.toLocaleLowerCase('tr').matchAll(/\p{L}+/gu), ...line.toLowerCase().matchAll(/\p{L}+/gu)].map((m) => m[0]);
  if (words.some((w) => OF_ONE_OFFER.has(w) || STEMS.test(w))) return true;
  // One word in capitals among others that are not: a code without digits, such as "YAZFIRSATI".
  return /\p{Ll}/u.test(line) && /(?<!\p{L})\p{Lu}{4,}(?!\p{L})/u.test(line);
}

interface Node { type?: unknown; props?: Record<string, unknown>; children?: unknown }

/** The lines of these designs that show a tone, the newest first and each once. */
export function voiceLines(documents: unknown[]): string[] {
  const found: string[] = [];
  const codes: string[] = [];
  const walk = (node: Node): void => {
    const { type, props = {} } = node;
    if (type === 'coupon_code' && typeof props.code === 'string') codes.push(props.code.toLowerCase());
    if ((type === 'heading' || (type === 'text' && (props.variant ?? 'normal') === 'normal')) && typeof props.text === 'string') found.push(props.text.replace(/\s+/g, ' ').trim());
    if (Array.isArray(node.children)) for (const child of node.children as unknown[]) if (child && typeof child === 'object') walk(child as Node);
  };
  for (const document of documents) {
    const root = (document as { root?: unknown } | null)?.root;
    if (root && typeof root === 'object') walk(root as Node);
  }
  return [...new Set(found)].filter((line) => (
    line.length >= 8 && line.length <= MAX_LENGTH && !carriesAnOffer(line) && wordProblems(line, '').length === 0
    && !codes.some((code) => line.toLowerCase().includes(code)))).slice(0, MAX_LINES);
}

export async function loadVoice(c: PoolClient, orgId: string, installationId: string): Promise<string[]> {
  const r = await c.query<{ design_document: unknown }>(
    `SELECT v.design_document
       FROM engage.website_popup_campaign_versions v
       JOIN engage.website_popup_campaigns p ON p.organization_id = v.organization_id AND p.id = v.campaign_id
      WHERE v.organization_id = $1 AND p.installation_id = $2 AND v.published_at IS NOT NULL
      ORDER BY v.published_at DESC LIMIT ${RECENT_VERSIONS}`, [orgId, installationId]);
  return voiceLines(r.rows.map((row) => row.design_document));
}

/** The lines for the prompt, or nothing when the shop has none yet. */
export function voicePrompt(lines: readonly string[]): string[] {
  if (lines.length === 0) return [];
  return [
    `How this shop writes. These lines are from pop-ups it published before. Take only the tone from them: how formal they are, how they speak to the visitor, how long the sentences are. What they talk about is over: never take an offer, a product, an occasion or a condition from them, and do not repeat a line.\n${lines.map((l) => `- ${l}`).join('\n')}`,
  ];
}
