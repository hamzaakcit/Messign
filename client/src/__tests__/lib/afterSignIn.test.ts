import { pageAfterSignIn, signInAddress } from '@/lib/afterSignIn';

const login = (more: { search?: string; state?: unknown } = {}) => ({ pathname: '/login', search: '', ...more });
const next = (address: string) => login({ search: `?next=${encodeURIComponent(address)}` });

describe('the page after signing in', () => {
  it('is the page a guard sent the person away from, with its search and hash', () => {
    const from = { pathname: '/marketing', search: '?section=customers', hash: '#list' };
    expect(pageAfterSignIn(login({ state: { from } }))).toBe('/marketing?section=customers#list');
  });

  it('is the workspace when nothing was asked for', () => {
    expect(pageAfterSignIn(login())).toBe('/dashboard');
    expect(pageAfterSignIn(login({ state: null }))).toBe('/dashboard');
    expect(pageAfterSignIn(login({ state: { from: {} } }))).toBe('/dashboard');
  });

  it('goes back to the page where the session ended', () => {
    const address = signInAddress({ pathname: '/marketing', search: '?section=segments', hash: '' });
    expect(address).toBe('/login?next=%2Fmarketing%3Fsection%3Dsegments');
    expect(pageAfterSignIn(login({ search: address.slice('/login'.length) }))).toBe('/marketing?section=segments');
  });

  it('never leaves this app, whoever wrote the link', () => {
    for (const bad of ['https://evil.example', '//evil.example', '//evil.example/marketing', '/\\evil.example/marketing', '/\t/evil.example/marketing', 'javascript:alert(1)', 'marketing', '']) {
      expect(pageAfterSignIn(next(bad)), bad).toBe('/dashboard');
    }
  });

  it('is never a page that is only about signing in, or the public front page', () => {
    for (const loop of ['/login', '/login?next=%2Flogin', '/signup', '/force-password-change', '/']) expect(pageAfterSignIn(next(loop)), loop).toBe('/dashboard');
    expect(signInAddress({ pathname: '/', search: '', hash: '' })).toBe('/login');
  });

  it('is the address itself when the sign-in form is drawn there (local development)', () => {
    expect(pageAfterSignIn({ pathname: '/marketing', search: '?look=new', state: null })).toBe('/marketing?look=new');
  });
});
