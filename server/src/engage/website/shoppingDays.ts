/**
 * The shopping days of Türkiye, with the next date of each. The ready-made templates (ADR-043) and the presets of "Write
 * with AI" (ADR-060) use this one list, so a day has the same name and date in both. Everything is in Türkiye time
 * (UTC+3 all year).
 *
 * Names and rules were looked up on 2026-12-29 (ADR-060). Ramazan and Kurban Bayramı move by about eleven days a year, so
 * they have no date here: a wrong one is worse than none.
 */

const DAY = 86_400_000;
const HOURS_AHEAD = 3 * 3_600_000;
const atMidnight = (year: number, month: number, day: number): number => Date.UTC(year, month - 1, day) - HOURS_AHEAD;
const yearOf = (now: Date): number => new Date(now.getTime() + HOURS_AHEAD).getUTCFullYear();
/** The end of the day `days` from now. */
export const endOfDay = (now: Date, days: number): string => {
  const local = new Date(now.getTime() + HOURS_AHEAD + days * DAY);
  return new Date(atMidnight(local.getUTCFullYear(), local.getUTCMonth() + 1, local.getUTCDate() + 1) - 60_000).toISOString();
};
const inWords = (at: number, day = true): string => new Date(at).toLocaleDateString('en-GB', { timeZone: 'Europe/Istanbul', ...(day ? { day: 'numeric' } : {}), month: 'long', year: 'numeric' });

/** The last moment the day is of use, and the day in words. */
export type NextTime = (now: Date) => { last: number; words: string };

/** The next time this day comes, today included. */
function next(dayIn: (year: number) => number, wholeMonth = false): NextTime {
  return (now) => {
    const lasts = (year: number): number => {
      const at = new Date(dayIn(year) + HOURS_AHEAD);
      return wholeMonth ? atMidnight(year, at.getUTCMonth() + 2, 1) : dayIn(year) + DAY;
    };
    const year = lasts(yearOf(now)) > now.getTime() ? yearOf(now) : yearOf(now) + 1;
    return { last: lasts(year), words: inWords(dayIn(year), !wholeMonth) };
  };
}
const fixedDay = (month: number, day: number): NextTime => next((year) => atMidnight(year, month, day));
const month = (value: number): NextTime => next((year) => atMidnight(year, value, 1), true);
/** The day of the month on which weekday number `which` falls. 0 is Sunday. For example the second Sunday of May. */
const nth = (year: number, inMonth: number, weekday: number, which: number): number => (
  1 + ((weekday + 7 - new Date(Date.UTC(year, inMonth - 1, 1)).getUTCDay()) % 7) + (which - 1) * 7);
const sundayOf = (value: number, which: number): NextTime => next((year) => atMidnight(year, value, nth(year, value, 0, which)));
/** Counted from the fourth Thursday of November, as the shops in Türkiye do too. */
const afterThanksgiving = (days: number): NextTime => next((year) => atMidnight(year, 11, nth(year, 11, 4, 4) + days));

interface ShoppingDay {
  en: string; tr: string;
  /** None for a day whose date cannot be worked out. */
  next?: NextTime;
  /** What a pop-up for this day is usually about, for the brief. */
  about: string;
  /** People expect a discount on this day, so the form asks which one. */
  sale?: true;
}

export const SHOPPING_DAYS = {
  'new-year': { en: 'New Year', tr: 'Yılbaşı', next: fixedDay(12, 31), about: 'Gift ideas for the New Year.' },
  'valentines-day': { en: "Valentine's Day", tr: 'Sevgililer Günü', next: fixedDay(2, 14), about: "Gift ideas for Valentine's Day." },
  'childrens-day': { en: "Children's Day", tr: 'Ulusal Egemenlik ve Çocuk Bayramı', next: fixedDay(4, 23), about: 'A warm greeting for the day, and our selection for children.' },
  'mothers-day': { en: "Mother's Day", tr: 'Anneler Günü', next: sundayOf(5, 2), about: "Gift ideas for Mother's Day." },
  'fathers-day': { en: "Father's Day", tr: 'Babalar Günü', next: sundayOf(6, 3), about: "Gift ideas for Father's Day." },
  'back-to-school': { en: 'Back to school', tr: 'Okula dönüş', next: month(9), about: 'Everything for the new school term in one place.' },
  'republic-day': { en: 'Republic Day', tr: 'Cumhuriyet Bayramı', next: fixedDay(10, 29), about: 'A respectful greeting for the day. It is not a sale.' },
  'november-sale': { en: 'November sale', tr: 'Kasım indirimleri', next: month(11), about: 'The sale runs through November.', sale: true },
  'eleven-eleven': { en: '11.11', tr: '11.11 indirimleri', next: fixedDay(11, 11), about: 'The sale on 11.11.', sale: true },
  'teachers-day': { en: "Teachers' Day", tr: 'Öğretmenler Günü', next: fixedDay(11, 24), about: "Small gifts for Teachers' Day." },
  'black-friday': { en: 'Black Friday', tr: 'Black Friday', next: afterThanksgiving(1), about: 'The Black Friday sale.', sale: true },
  'cyber-monday': { en: 'Cyber Monday', tr: 'Siber Pazartesi', next: afterThanksgiving(4), about: 'The Cyber Monday sale.', sale: true },
  bayram: { en: 'Ramazan or Kurban Bayramı', tr: 'Bayram', about: 'A warm greeting for the holiday, the same for both. It is not a sale.' },
} satisfies Record<string, ShoppingDay>;
export type ShoppingDayId = keyof typeof SHOPPING_DAYS;

export interface ShoppingDayView { id: string; name: string; when: string | null; about: string; sale: boolean; /** The line for the brief. */ line: string }

/** The days, the next one first and the ones without a date last. */
export function listShoppingDays(now = new Date()): Array<ShoppingDayView & { last: number | null }> {
  return Object.entries(SHOPPING_DAYS as Record<string, ShoppingDay>).map(([id, day]) => {
    const at = day.next?.(now) ?? null;
    return {
      id, name: day.en, when: at?.words ?? null, about: day.about, sale: day.sale === true, last: at?.last ?? null,
      line: `Occasion: ${day.en}${day.tr === day.en ? '' : ` (in Turkish: ${day.tr})`}${at ? `, ${at.words}` : ''}. ${day.about}`,
    };
  }).sort((a, b) => (a.last ?? Infinity) - (b.last ?? Infinity) || 0);
}
