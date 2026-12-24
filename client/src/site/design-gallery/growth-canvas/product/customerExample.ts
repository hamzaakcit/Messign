/** Eight invented customers. Spending is counted in jars of cream, so each language can show it in its own currency. */
export type SampleCustomer = { id: string; jars: number; lastOrderDays: number; email: boolean };

const others: readonly SampleCustomer[] = [
  { id: 'C-1057', jars: 5, lastOrderDays: 12, email: true },
  { id: 'C-1063', jars: 1, lastOrderDays: 80, email: true },
  { id: 'C-1071', jars: 4, lastOrderDays: 64, email: false },
  { id: 'C-1088', jars: 3, lastOrderDays: 21, email: true },
  { id: 'C-1090', jars: 6, lastOrderDays: 95, email: true },
  { id: 'C-1103', jars: 2, lastOrderDays: 8, email: false },
  { id: 'C-1116', jars: 1, lastOrderDays: 150, email: true },
];

export const followedId = 'C-1042';

/** All eight, with the followed customer as the visitor has changed them: one more jar an order, or unsubscribed. */
export const sampleCustomers = (newOrders: number, email: boolean): readonly SampleCustomer[] => [
  { id: followedId, jars: 2 + newOrders, lastOrderDays: newOrders ? 0 : 45, email }, ...others,
];

export const conditions = ['spent', 'quiet', 'consent'] as const;
export type Condition = typeof conditions[number];
export const spentJars = 3;
export const quietDays = 30;

const tests: Record<Condition, (customer: SampleCustomer) => boolean> = {
  spent: ({ jars }) => jars >= spentJars,
  quiet: ({ lastOrderDays }) => lastOrderDays > quietDays,
  consent: ({ email }) => email,
};

/** A segment needs at least one condition; without one nobody is in it. */
export const inSegment = (customer: SampleCustomer, chosen: readonly Condition[], combine: 'all' | 'any') =>
  chosen.length > 0 && (combine === 'all' ? chosen.every((id) => tests[id](customer)) : chosen.some((id) => tests[id](customer)));

export const moments = ['day', 'night', 'third'] as const;
export type Moment = typeof moments[number];
export type Reason = 'suppressed' | 'no_consent' | 'quiet_hours' | 'frequency_cap';

/**
 * The checks a marketing email meets, in the send gate's order. Quiet hours alone only delay a message; any other reason
 * blocks it. Unsubscribing both withdraws consent and suppresses the address, so it gives two reasons.
 */
export function decide(email: boolean, moment: Moment): { decision: 'sent' | 'later' | 'blocked'; reasons: Reason[] } {
  const reasons: Reason[] = [];
  if (!email) reasons.push('suppressed', 'no_consent');
  if (moment === 'night') reasons.push('quiet_hours');
  if (moment === 'third') reasons.push('frequency_cap');
  if (!reasons.length) return { decision: 'sent', reasons };
  return { decision: reasons.every((reason) => reason === 'quiet_hours') ? 'later' : 'blocked', reasons };
}
