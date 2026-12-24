import { describe, expect, it } from 'vitest';
import { canvasReducer, goalChannels, initialCanvas } from '@/site/design-gallery/growth-canvas/canvasState';

// The Growth Canvas gallery is a review surface, not a shipped route. These tests pin the
// interaction rules the 04R.2 notes describe: selection persistence, reset, branching and
// the prospective-to-simulated outcome boundary.
describe('Growth Canvas state', () => {
  it('starts on cart recovery with email and no completed simulation', () => {
    expect(initialCanvas).toEqual({ goal: 'recovery', channel: 'email', complete: false });
  });

  it('selecting a new goal selects its first channel and clears any completed simulation', () => {
    const completed = canvasReducer(initialCanvas, { type: 'simulate' });
    const moved = canvasReducer(completed, { type: 'goal', goal: 'social' });
    expect(moved).toEqual({ goal: 'social', channel: goalChannels.social[0], complete: false });
  });

  it('re-selecting the current goal keeps the same state object', () => {
    const completed = canvasReducer(initialCanvas, { type: 'simulate' });
    expect(canvasReducer(completed, { type: 'goal', goal: 'recovery' })).toBe(completed);
  });

  it('accepts only channels that belong to the selected goal', () => {
    expect(canvasReducer(initialCanvas, { type: 'channel', channel: 'instagram' })).toBe(initialCanvas);
    const sms = canvasReducer(initialCanvas, { type: 'channel', channel: 'sms' });
    expect(sms).toEqual({ goal: 'recovery', channel: 'sms', complete: false });
  });

  it('a different channel clears a completed simulation, the same channel does not', () => {
    const completed = canvasReducer(initialCanvas, { type: 'simulate' });
    expect(canvasReducer(completed, { type: 'channel', channel: 'email' })).toBe(completed);
    const changed = canvasReducer(completed, { type: 'channel', channel: 'whatsapp' });
    expect(changed).toEqual({ goal: 'recovery', channel: 'whatsapp', complete: false });
  });

  it('simulation is idempotent and reset keeps the visitor selection', () => {
    const once = canvasReducer(initialCanvas, { type: 'simulate' });
    expect(once.complete).toBe(true);
    expect(canvasReducer(once, { type: 'simulate' })).toBe(once);
    const reset = canvasReducer(canvasReducer(once, { type: 'channel', channel: 'push' }), { type: 'simulate' });
    const cleared = canvasReducer(reset, { type: 'reset' });
    expect(cleared).toEqual({ goal: 'recovery', channel: 'push', complete: false });
  });

  it('every goal has at least one channel, so a goal switch always lands on a valid channel', () => {
    for (const [goal, channels] of Object.entries(goalChannels)) {
      expect(channels.length, goal).toBeGreaterThan(0);
      const state = canvasReducer(initialCanvas, { type: 'goal', goal: goal as keyof typeof goalChannels });
      expect(goalChannels[state.goal]).toContain(state.channel);
    }
  });
});
