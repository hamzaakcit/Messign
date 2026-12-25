import { describe, expect, it } from 'vitest';

/**
 * Found by the business-start dry run (WP-34): `engage:simulate-carts --dispatch` failed every message with `no_adapter`,
 * because the script loaded the dispatcher without the module that registers the providers. This file imports only what the
 * script imports, so another test's import cannot hide the gap.
 */
describe('the cart simulator, loaded on its own', () => {
  it('has the mock provider registered', async () => {
    await import('../../engage/simulator/runCartSimulation.js');
    const { getAdapter } = await import('../../engage/messaging/adapter.js');
    expect(getAdapter('mock')?.provider).toBe('mock');
  });
});
