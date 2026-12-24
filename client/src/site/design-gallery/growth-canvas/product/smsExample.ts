/**
 * How a text message is counted, by the GSM 03.38 alphabets: 160 characters in one part of the default 7-bit alphabet
 * (153 once it splits), and 70 (67) as soon as one character is outside it. The national language shift tables some
 * routes use for Turkish are not applied; the page says so.
 */
const BASIC = new Set('@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà');
/** Characters of the extension table take two places. */
const EXTENDED = new Set('^{}\\[~]|€');

export type SmsCount = { unicode: boolean; length: number; limit: number; parts: number; outside: string[] };

export function smsCount(text: string): SmsCount {
  const characters = [...text];
  const outside = [...new Set(characters.filter((character) => !BASIC.has(character) && !EXTENDED.has(character)))];
  const unicode = outside.length > 0;
  // Unicode counts UTF-16 units, so an emoji takes two.
  const length = unicode ? text.length : characters.reduce((sum, character) => sum + (EXTENDED.has(character) ? 2 : 1), 0);
  const [single, split] = unicode ? [70, 67] : [160, 153];
  const parts = length <= single ? 1 : Math.ceil(length / split);
  return { unicode, length, limit: parts === 1 ? single : split, parts, outside };
}

/** Turkish letters written without their marks, as some senders do to keep a text short. */
export function plainTurkish(text: string): string {
  const plain: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ş: 's', İ: 'I', Ğ: 'G', Ş: 'S' };
  return text.replace(/[çğışİĞŞ]/g, (letter) => plain[letter]!);
}

export const SENDER_NAME = /^[A-Za-z0-9 .-]{3,11}$/;
