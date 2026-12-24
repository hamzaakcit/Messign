/** A year of one invented customer, month by month. Spending is counted in jars, so each language shows its own currency. */
export const lastMonth = 11;
const monthDays = 30;

export type Passport = { orders: readonly number[]; emailEnded: number | null; whatsappGiven: number | null };
export const lives = ['steady', 'once', 'back'] as const;
export type Life = typeof lives[number];
export const lifeOf: Record<Life, Passport> = {
  steady: { orders: [0, 2, 5, 7, 10], emailEnded: null, whatsappGiven: 5 },
  once: { orders: [1], emailEnded: null, whatsappGiven: null },
  back: { orders: [0, 1, 8], emailEnded: null, whatsappGiven: 8 },
};

export type Facts = { orders: number; daysSince: number | null; email: boolean; whatsapp: boolean };
/** What the record would say in a given month: nothing from later months counts. */
export function factsIn({ orders, emailEnded, whatsappGiven }: Passport, month: number): Facts {
  const past = orders.filter((value) => value <= month);
  return {
    orders: past.length,
    daysSince: past.length ? (month - Math.max(...past)) * monthDays : null,
    email: emailEnded === null || emailEnded > month,
    whatsapp: whatsappGiven !== null && whatsappGiven <= month,
  };
}

/** Four segments a team could save. Every condition is one a Messign segment can hold. */
export const passportSegments = ['first', 'loyal', 'quiet', 'whatsapp'] as const;
export type PassportSegment = typeof passportSegments[number];
export const loyalJars = 3;
export const quietAfter = 60;
export const newWithin = 60;

type Condition = 'oneOrder' | 'recent' | 'spent' | 'silent' | 'email' | 'whatsapp';
const rules: Record<PassportSegment, readonly Condition[]> = {
  first: ['oneOrder', 'recent'], loyal: ['spent', 'email'], quiet: ['silent', 'email'], whatsapp: ['whatsapp'],
};
const tests: Record<Condition, (facts: Facts) => boolean> = {
  oneOrder: ({ orders }) => orders === 1,
  recent: ({ daysSince }) => daysSince !== null && daysSince <= newWithin,
  spent: ({ orders }) => orders >= loyalJars,
  silent: ({ daysSince }) => daysSince !== null && daysSince > quietAfter,
  email: ({ email }) => email,
  whatsapp: ({ whatsapp }) => whatsapp,
};
export type { Condition as PassportCondition };

export const conditionsOf = (segment: PassportSegment, facts: Facts) => rules[segment].map((id) => ({ id, met: tests[id](facts) }));
export const isIn = (segment: PassportSegment, facts: Facts) => conditionsOf(segment, facts).every(({ met }) => met);
export const months = Array.from({ length: lastMonth + 1 }, (_, month) => month);
export const monthsIn = (segment: PassportSegment, passport: Passport) => months.filter((month) => isIn(segment, factsIn(passport, month)));
