import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../engage/email-studio/aiEmailRepository.js', () => ({
  AiEmailRepository: {
    getProjectWithVersions: vi.fn(),
  },
}));

import { AiEmailRepository } from '../../engage/email-studio/aiEmailRepository.js';
import { exportGenerationForCampaign } from '../../engage/email-studio/export-for-campaign.js';

describe('exportGenerationForCampaign', () => {
  beforeEach(() => {
    vi.mocked(AiEmailRepository.getProjectWithVersions).mockReset();
  });

  it('exports the newest generation by default', async () => {
    vi.mocked(AiEmailRepository.getProjectWithVersions).mockResolvedValue({
      project: {
        id: '22222222-2222-2222-2222-222222222222',
        organization_id: '11111111-1111-1111-1111-111111111111',
        created_by: 'user',
        title: 'Spring Drop',
        brand_context: {},
        current_version: 2,
        latest_status: 'ready',
        last_error: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      generations: [
        {
          id: 'g2',
          project_id: '22222222-2222-2222-2222-222222222222',
          organization_id: '11111111-1111-1111-1111-111111111111',
          version_number: 2,
          generation_type: 'surgical_revision',
          parent_version: 1,
          prompt: 'Darker hero',
          target_section_id: null,
          creative_brief: null,
          copy_deck: {
            subjectLine: 'Quiet spring pieces',
            preheaderText: 'Linen, light, and one quiet offer for early access.',
            sections: [],
          },
          generated_assets: {},
          tsx_source: null,
          compiled_html: '<html><body>v2</body></html>',
          plain_text: 'v2 plain',
          qa_report: { status: 'passed_with_warnings', passed: true, score: 88, issues: [], summary: 'ok', htmlByteSize: 100, gmailClipSafe: true, checks: [] },
          metrics: {},
          created_at: new Date().toISOString(),
        },
        {
          id: 'g1',
          project_id: '22222222-2222-2222-2222-222222222222',
          organization_id: '11111111-1111-1111-1111-111111111111',
          version_number: 1,
          generation_type: 'full',
          parent_version: null,
          prompt: 'Launch',
          target_section_id: null,
          creative_brief: null,
          copy_deck: null,
          generated_assets: {},
          tsx_source: null,
          compiled_html: '<html><body>v1</body></html>',
          plain_text: 'v1 plain',
          qa_report: { passed: true },
          metrics: {},
          created_at: new Date().toISOString(),
        },
      ],
    });

    const payload = await exportGenerationForCampaign({
      organizationId: '11111111-1111-1111-1111-111111111111',
      projectId: '22222222-2222-2222-2222-222222222222',
    });

    expect(payload.versionNumber).toBe(2);
    expect(payload.subjectLine).toBe('Quiet spring pieces');
    expect(payload.htmlBody).toContain('v2');
    expect(payload.generatorSource).toBe('ai-email-studio');
    expect(payload.qaStatus).toBe('passed_with_warnings');
  });

  it('rejects missing compiled HTML', async () => {
    vi.mocked(AiEmailRepository.getProjectWithVersions).mockResolvedValue({
      project: {
        id: '22222222-2222-2222-2222-222222222222',
        organization_id: '11111111-1111-1111-1111-111111111111',
        created_by: 'user',
        title: 'Empty',
        brand_context: {},
        current_version: 1,
        latest_status: 'failed',
        last_error: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      generations: [
        {
          id: 'g1',
          project_id: '22222222-2222-2222-2222-222222222222',
          organization_id: '11111111-1111-1111-1111-111111111111',
          version_number: 1,
          generation_type: 'full',
          parent_version: null,
          prompt: 'x',
          target_section_id: null,
          creative_brief: null,
          copy_deck: null,
          generated_assets: {},
          tsx_source: null,
          compiled_html: null,
          plain_text: null,
          qa_report: null,
          metrics: {},
          created_at: new Date().toISOString(),
        },
      ],
    });

    await expect(
      exportGenerationForCampaign({
        organizationId: '11111111-1111-1111-1111-111111111111',
        projectId: '22222222-2222-2222-2222-222222222222',
        versionNumber: 1,
      }),
    ).rejects.toThrow(/compiled production HTML/i);
  });
});
