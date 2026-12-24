/**
 * The sample figures of the email example. They are invented, and they add up: everyone with consent ends in exactly one
 * row. There are no open or click figures, because Messign does not record them for email.
 */
export const emailAudience = { inSegment: 1200, consented: 940 };

export function emailOutcome(holdout: boolean) {
  return holdout
    ? { sent: 801, suppressed: 18, capped: 13, bounced: 14, heldOut: 94 }
    : { sent: 891, suppressed: 20, capped: 14, bounced: 15, heldOut: 0 };
}
