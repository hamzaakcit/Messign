import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ContentItem } from '@/lib/marketingApi';

/** A member of a shop may look at emails; only an admin creates, changes and publishes them (the server refuses, too). */

const access = vi.hoisted(() => ({ readOnly: false }));
vi.mock('@/engage/engageAccess', async (original) => ({
  ...(await original<typeof import('@/engage/engageAccess')>()),
  useEngageReadOnly: () => access.readOnly,
}));
vi.mock('@/lib/socket', () => ({ getSocket: () => null, connectSocket: () => null }));

const project = { id: 'p1', organization_id: 'o1', created_by: 'u1', title: 'Spring', brand_context: {}, current_version: 1, latest_status: 'completed', last_error: null, created_at: '', updated_at: '' };
const generation = { id: 'g1', project_id: 'p1', version_number: 1, compiled_html: '<p>Hello</p>', subject_line: 'Hello' };
vi.mock('@/features/email-studio/hooks/useEmailStudioApi', () => {
  const mutation = () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false });
  return {
    useEmailStudioProjects: () => ({ data: { projects: [project] } }),
    useEmailStudioProjectDetail: () => ({ data: { project, generations: [generation] } }),
    useGenerateEmailMutation: mutation, useReviseEmailMutation: mutation, useExportToCampaignMutation: mutation,
    usePublishStudioTemplateMutation: mutation, useEmailStudioSocketSync: () => undefined,
  };
});
vi.mock('@/features/email-studio/components/EmailLiveCanvas', () => ({ EmailLiveCanvas: () => <div data-testid="canvas" /> }));

import { EmailStudioRoute } from '@/features/email-studio/EmailStudioRoute';
import { useEmailStudioStore } from '@/features/email-studio/stores/useEmailStudioStore';
import { useAuthStore } from '@/stores/authStore';
import { ContentEmailStudioControls } from '@/pages/marketing/components/ContentEmailStudioControls';

const show = (ui: JSX.Element) => render(
  <QueryClientProvider client={new QueryClient()}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>,
);
const email = {
  id: 'c1', title: 'Spring', content_type: 'email', channel: 'email', status: 'draft', body: 'Hello', body_html: '<p>Hello</p>',
  body_design: { generatorSource: 'ai-email-studio', ai_email_project_id: 'p1', language: 'en' },
} as unknown as ContentItem;

beforeEach(() => useEmailStudioStore.getState().setActiveProject('p1'));

describe('the email studio for an admin', () => {
  beforeEach(() => { access.readOnly = false; });
  it('creates, changes and publishes', () => {
    show(<EmailStudioRoute />);
    expect(screen.getByRole('button', { name: /generate agency-grade email/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Prepare to send' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Apply' })).toBeTruthy();
    expect(screen.queryByTestId('email-studio-read-only')).toBeNull();
  });
  it('can change an email from its Lucy card', () => {
    show(<ContentEmailStudioControls content={email} />);
    expect(screen.getByTestId('studio-prepare-send')).toBeTruthy();
    expect(screen.getByTestId('studio-quick-fixes')).toBeTruthy();
  });
});

describe('the email studio for a member', () => {
  beforeEach(() => { access.readOnly = true; });
  it('says who can change emails and shows the designs', () => {
    show(<EmailStudioRoute />);
    expect(screen.getByTestId('email-studio-read-only').textContent).toContain('Only an admin');
    expect(screen.getByRole('button', { name: /Spring/ })).toBeTruthy();
    expect(screen.getByTestId('canvas')).toBeTruthy();
    for (const name of [/generate agency-grade email/i, 'Prepare to send', 'Apply', 'New']) expect(screen.queryByRole('button', { name })).toBeNull();
  });
  it('shows the email on its Lucy card without the buttons that would be refused', () => {
    show(<ContentEmailStudioControls content={email} />);
    expect(screen.getByTestId('email-studio-html-preview')).toBeTruthy();
    expect(screen.getByTestId('content-email-studio-controls').textContent).toContain('Only an admin');
    expect(screen.queryByTestId('studio-prepare-send')).toBeNull();
    expect(screen.queryByTestId('studio-quick-fixes')).toBeNull();
  });
});

describe('a link into a marketing draft, for somebody who may not change marketing', () => {
  const at = (url: string) => render(
    <QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[url]}><EmailStudioRoute /></MemoryRouter></QueryClientProvider>,
  );
  beforeEach(() => {
    access.readOnly = false; // an admin in engage, but not a manager or admin of the organization
    useAuthStore.setState({ user: { id: 'u1', role: 'member' } as never });
  });
  it.each(['?contentId=c1', '?campaignId=c1'])('opens %s to look at, and says who can change it', (query) => {
    at(`/marketing/email-studio${query}`);
    expect(screen.getByTestId('email-studio-read-only').textContent).toContain('Only a manager or admin');
    expect(screen.queryByRole('button', { name: /generate agency-grade email/i })).toBeNull();
  });
  it('leaves their own engage work alone', () => {
    at('/marketing/email-studio');
    expect(screen.queryByTestId('email-studio-read-only')).toBeNull();
  });
});
