/** Its own file: it loads the module again for every case, which would give the other frame tests a second copy. */
describe('the look a browser starts with (ADR-062)', () => {
  it.each([[null, 'old'], ['', 'old'], ['true', 'old'], ['old', 'old'], ['new', 'new']])('remembered: %s, shown: %s', async (stored, look) => {
    localStorage.clear();
    if (stored !== null) localStorage.setItem('messign-look', stored);
    vi.resetModules();
    const { useLookStore } = await import('@/engage/shell/look');
    expect(useLookStore.getState().look).toBe(look);
  });
});
