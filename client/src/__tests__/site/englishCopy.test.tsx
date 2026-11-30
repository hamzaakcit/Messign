/**
 * English copy regression. Each public page is rendered and its visible text, aria labels, title and description are compared
 * with the fixture recorded from the English site before the localisation architecture. A change to English copy is a
 * deliberate change: update the fixture in the same commit, after review.
 */
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { expect, it } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { CompanyPage } from '@/site/CompanyPage';
import { ContactPage } from '@/site/ContactPage';
import { DevelopersPage } from '@/site/DevelopersPage';
import { EngagePage } from '@/site/EngagePage';
import { HomePage } from '@/site/HomePage';
import { InfrastructurePage } from '@/site/InfrastructurePage';
import { SiteFooter } from '@/site/SiteFooter';
import { SiteNav } from '@/site/SiteNav';
import { SolutionPage } from '@/site/SolutionPage';
import { SiteNotFound } from '@/site/NotFoundPage';

interface Dump {
  text: string;
  labels: string[];
  title: string;
  description: string | null;
}

function capture(node: JSX.Element, path: string, routePath: string): Dump {
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={routePath} element={node} />
      </Routes>
    </MemoryRouter>,
  );
  const labels = Array.from(view.container.querySelectorAll('[aria-label]')).map((el) => el.getAttribute('aria-label') ?? '');
  const description = document.querySelector('meta[name="description"]')?.getAttribute('content') ?? null;
  const dump: Dump = {
    text: (view.container.textContent ?? '').replace(/\s+/g, ' ').trim(),
    labels,
    title: document.title,
    description,
  };
  cleanup();
  return dump;
}

it('English public copy matches the recorded fixture on every public page', () => {
  const out: Record<string, Dump> = {
    home: capture(<HomePage />, '/', '/'),
    engage: capture(<EngagePage />, '/engage', '/engage'),
    developers: capture(<DevelopersPage />, '/developers', '/developers'),
    company: capture(<CompanyPage />, '/company', '/company'),
    contact: capture(<ContactPage />, '/contact', '/contact'),
    infrastructure: capture(<InfrastructurePage />, '/infrastructure', '/infrastructure'),
    'solution-engagement': capture(<SolutionPage />, '/solutions/engagement', '/solutions/:slug'),
    'solution-automation': capture(<SolutionPage />, '/solutions/automation', '/solutions/:slug'),
    'solution-enterprise': capture(<SolutionPage />, '/solutions/enterprise', '/solutions/:slug'),
    'solution-wholesale': capture(<SolutionPage />, '/solutions/wholesale', '/solutions/:slug'),
    'not-found': capture(<SiteNotFound />, '/not-found', '/not-found'),
    nav: capture(<SiteNav isAuthenticated={false} />, '/', '/'),
    footer: capture(<SiteFooter />, '/', '/'),
  };
  const recorded = JSON.parse(readFileSync(resolve(__dirname, 'fixtures/english-copy.json'), 'utf8')) as typeof out;
  expect(Object.keys(out).sort()).toEqual(Object.keys(recorded).sort());
  for (const key of Object.keys(recorded)) {
    expect(out[key], key).toEqual(recorded[key]);
  }
});
