import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  ContentEmailStudioControls,
  isAiEmailStudioContent,
} from '@/pages/marketing/components/ContentEmailStudioControls';
import { ContentEmailSection } from '@/pages/marketing/components/ContentEmailSection';
import type { ContentItem } from '@/lib/marketingApi';

function emailItem(overrides: Partial<ContentItem> = {}): ContentItem {
  return {
    id: 'c1',
    organization_id: 'o1',
    title: 'Test email',
    content_type: 'email',
    channel: 'email',
    status: 'draft',
    body: 'Email Studio is designing this message…\n\nUnsubscribe: {{unsubscribe_url}}',
    body_html: null,
    body_design: {
      generatorSource: 'ai-email-studio',
      ai_email_project_id: '11111111-1111-1111-1111-111111111111',
      language: 'tr',
    },
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  } as ContentItem;
}

function wrap(ui: React.ReactElement): JSX.Element {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('ContentEmailStudioControls', () => {
  it('recognizes Studio-backed content and links into Email Studio', () => {
    const content = emailItem();
    expect(isAiEmailStudioContent(content)).toBe(true);
    render(wrap(<ContentEmailStudioControls content={content} />));
    expect(screen.getByTestId('content-email-studio-controls')).toBeTruthy();
    expect(screen.getByTestId('open-email-studio').getAttribute('href')).toContain(
      'projectId=11111111-1111-1111-1111-111111111111',
    );
    expect(document.body.textContent).not.toMatch(/Section \w+: \{/);
  });

  it('shows quick fixes and prepare-to-send when HTML is ready', () => {
    render(
      wrap(
        <ContentEmailStudioControls
          content={emailItem({ body_html: '<html><body><p>Hi {{unsubscribe_url}}</p></body></html>' })}
        />,
      ),
    );
    expect(screen.getByTestId('studio-quick-fixes')).toBeTruthy();
    expect(screen.getByTestId('studio-prepare-send')).toBeTruthy();
    expect(screen.getByTestId('email-studio-html-preview')).toBeTruthy();
  });

  it('ContentEmailSection routes Studio rows away from Unlayer controls', () => {
    render(wrap(<ContentEmailSection content={emailItem()} onUpdated={() => undefined} />));
    expect(screen.getByTestId('content-email-studio-controls')).toBeTruthy();
    expect(screen.queryByTitle('Email builder')).toBeNull();
  });
});
