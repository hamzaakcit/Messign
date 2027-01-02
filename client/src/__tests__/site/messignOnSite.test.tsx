import { act, cleanup, render } from '@testing-library/react';
import { MemoryRouter, useNavigate, type NavigateFunction } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { MessignOnSite, isMessignPage } from '@/site/MessignOnSite';

const queued = () => ((window as unknown as { Messign?: { q?: unknown[][] } }).Messign?.q ?? []);
const open = (path: string, siteKey?: string) => render(<MemoryRouter initialEntries={[path]}><MessignOnSite siteKey={siteKey} /></MemoryRouter>);

afterEach(() => {
  cleanup();
  document.getElementById('messign-loader')?.remove();
  delete (window as unknown as { Messign?: unknown }).Messign;
});

describe('Messign on messign.com', () => {
  it('loads nothing until the build has a site key', () => {
    open('/');
    expect(document.getElementById('messign-loader')).toBeNull();
  });

  it('loads on a public page with the consent bar in the language of the page', () => {
    open('/tr/', 'mpk_test');
    expect(document.getElementById('messign-loader')?.getAttribute('src')).toBe('/sdk/v1/loader.js');
    expect(queued()).toEqual([['init', { siteKey: 'mpk_test' }], ['consentBanner', { locale: 'tr' }], ['popups'], ['page']]);
  });

  it('changes the language of the bar when the language menu changes the page', () => {
    let go: NavigateFunction = () => {};
    function Menu(): null { go = useNavigate(); return null; }
    render(<MemoryRouter initialEntries={['/tr/solutions']}><Menu /><MessignOnSite siteKey="mpk_test" /></MemoryRouter>);
    act(() => go('/en/solutions'));
    expect(queued().slice(-2)).toEqual([['consentBanner', { locale: 'en' }], ['page']]);
    expect(document.querySelectorAll('#messign-loader')).toHaveLength(1);
  });

  it.each(['/login', '/signup', '/join', '/u/token', '/dashboard', '/marketing', '/admin'])('stays off %s', (path) => {
    open(path, 'mpk_test');
    expect(isMessignPage(path)).toBe(false);
    expect(document.getElementById('messign-loader')).toBeNull();
  });

  it.each(['/', '/en/', '/de/', '/products/web-push', '/contact'])('runs on %s', (path) => expect(isMessignPage(path)).toBe(true));
});
