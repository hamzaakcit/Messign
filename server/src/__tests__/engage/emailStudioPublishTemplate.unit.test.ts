import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../engage/email-studio/export-for-campaign.js', () => ({
  exportGenerationForCampaign: vi.fn(),
}));

vi.mock('../../engage/templates/templates.js', () => ({
  createTemplate: vi.fn(),
  addTemplateVersion: vi.fn(),
  listTemplates: vi.fn(),
  TemplateConflictError: class TemplateConflictError extends Error {},
  TemplateInputError: class TemplateInputError extends Error {},
  TemplateNotFoundError: class TemplateNotFoundError extends Error {},
}));

vi.mock('../../dal/marketing/content.js', () => ({
  syncAiEmailStudioHtmlToMarketingContent: vi.fn(),
}));

import { exportGenerationForCampaign } from '../../engage/email-studio/export-for-campaign.js';
import {
  addTemplateVersion,
  createTemplate,
  listTemplates,
  TemplateConflictError,
} from '../../engage/templates/templates.js';
import { syncAiEmailStudioHtmlToMarketingContent } from '../../dal/marketing/content.js';
import { publishStudioEmailAsTemplate } from '../../engage/email-studio/bridges/publish-template.bridge.js';

const ORG = '11111111-1111-1111-1111-111111111111';
const USER = '22222222-2222-2222-2222-222222222222';
const PROJECT = '33333333-3333-3333-3333-333333333333';

describe('publishStudioEmailAsTemplate', () => {
  beforeEach(() => {
    vi.mocked(exportGenerationForCampaign).mockReset();
    vi.mocked(createTemplate).mockReset();
    vi.mocked(addTemplateVersion).mockReset();
    vi.mocked(listTemplates).mockReset();
    vi.mocked(syncAiEmailStudioHtmlToMarketingContent).mockReset();
  });

  it('creates an Engage template and syncs Lucy HTML', async () => {
    vi.mocked(exportGenerationForCampaign).mockResolvedValue({
      projectId: PROJECT,
      versionNumber: 1,
      subjectLine: 'Spring drop',
      preheaderText: 'Early access',
      htmlBody: '<html><body><p>Hello</p></body></html>',
      plainTextBody: 'Hello',
      generatorSource: 'ai-email-studio',
      qaStatus: 'passed',
    });
    vi.mocked(createTemplate).mockResolvedValue({
      template: {
        id: '44444444-4444-4444-4444-444444444444',
        key: `studio-${PROJECT.replace(/-/g, '').slice(0, 20)}`,
        name: 'Spring drop',
        channel: 'email',
        createdAt: '2026-01-01T00:00:00.000Z',
        latestVersion: 1,
      },
      version: {
        id: 'v1',
        version: 1,
        subject: 'Spring drop',
        html: '<html><body><p>Hello</p><p><a href="{{unsubscribe_url}}">Unsubscribe</a></p></body></html>',
        text: 'Hello\n\nUnsubscribe: {{unsubscribe_url}}',
        variables: [],
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    });
    vi.mocked(syncAiEmailStudioHtmlToMarketingContent).mockResolvedValue({ contentId: 'c1' });

    const result = await publishStudioEmailAsTemplate({
      organizationId: ORG,
      userId: USER,
      projectId: PROJECT,
    });

    expect(result.created).toBe(true);
    expect(result.template.id).toBe('44444444-4444-4444-4444-444444444444');
    expect(result.export.htmlBody).toMatch(/unsubscribe_url/);
    expect(syncAiEmailStudioHtmlToMarketingContent).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG,
        projectId: PROJECT,
        engageTemplateId: '44444444-4444-4444-4444-444444444444',
      }),
    );
  });

  it('adds a version when the studio key already exists', async () => {
    vi.mocked(exportGenerationForCampaign).mockResolvedValue({
      projectId: PROJECT,
      versionNumber: 2,
      subjectLine: 'Spring drop v2',
      preheaderText: '',
      htmlBody: '<p>Hi {{unsubscribe_url}}</p>',
      plainTextBody: 'Hi {{unsubscribe_url}}',
      generatorSource: 'ai-email-studio',
      qaStatus: 'passed',
    });
    vi.mocked(createTemplate).mockRejectedValue(new TemplateConflictError('exists'));
    const key = `studio-${PROJECT.replace(/-/g, '').slice(0, 20)}`;
    vi.mocked(listTemplates).mockResolvedValue([
      {
        id: '55555555-5555-5555-5555-555555555555',
        key,
        name: 'Old',
        channel: 'email',
        createdAt: '2026-01-01T00:00:00.000Z',
        latestVersion: 1,
      },
    ]);
    vi.mocked(addTemplateVersion).mockResolvedValue({
      id: 'v2',
      version: 2,
      subject: 'Spring drop v2',
      html: '<p>Hi {{unsubscribe_url}}</p>',
      text: 'Hi {{unsubscribe_url}}',
      variables: [],
      createdAt: '2026-01-02T00:00:00.000Z',
    });
    vi.mocked(syncAiEmailStudioHtmlToMarketingContent).mockResolvedValue(null);

    const result = await publishStudioEmailAsTemplate({
      organizationId: ORG,
      userId: USER,
      projectId: PROJECT,
    });

    expect(result.created).toBe(false);
    expect(result.version.version).toBe(2);
    expect(addTemplateVersion).toHaveBeenCalled();
  });
});
