import { beforeEach, describe, expect, it, vi } from 'vitest';

const query = vi.fn();

vi.mock('../../engage/db.js', () => ({
  withEngageTenant: async (_organizationId: string, fn: (client: { query: typeof query }) => Promise<unknown>) =>
    fn({ query }),
}));

import { AiEmailRepository } from '../../engage/email-studio/aiEmailRepository.js';

describe('AiEmailRepository', () => {
  beforeEach(() => {
    query.mockReset();
  });

  it('creates a queued project in the engage schema', async () => {
    query.mockResolvedValueOnce({
      rows: [{
        id: 'p1',
        organization_id: '11111111-1111-1111-1111-111111111111',
        created_by: 'u1',
        title: 'Spring',
        brand_context: { brandName: 'Maison' },
        current_version: 0,
        latest_status: 'queued',
        last_error: null,
        created_at: new Date('2026-01-01T00:00:00.000Z'),
        updated_at: new Date('2026-01-01T00:00:00.000Z'),
      }],
    });

    const project = await AiEmailRepository.createProject(
      '11111111-1111-1111-1111-111111111111',
      'u1',
      'Spring',
      { brandName: 'Maison' },
    );

    expect(project.latest_status).toBe('queued');
    expect(project.created_at).toBe('2026-01-01T00:00:00.000Z');
    expect(String(query.mock.calls[0]?.[0])).toContain('engage.ai_email_projects');
  });

  it('saves the next generation without nested BEGIN/COMMIT', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ next_ver: 1 }] })
      .mockResolvedValueOnce({
        rows: [{
          id: 'g1',
          project_id: 'p1',
          organization_id: '11111111-1111-1111-1111-111111111111',
          version_number: 1,
          generation_type: 'full',
          parent_version: null,
          prompt: 'Design a quiet spring campaign email.',
          target_section_id: null,
          creative_brief: { campaignTitle: 'Spring' },
          copy_deck: { subjectLine: 'Quiet spring pieces' },
          generated_assets: {},
          tsx_source: 'export default function GeneratedEmail(){return null}',
          compiled_html: '<html></html>',
          plain_text: 'Quiet spring',
          qa_report: { passed: true },
          metrics: { attempts: 1 },
          created_at: new Date('2026-01-01T00:00:00.000Z'),
        }],
      })
      .mockResolvedValueOnce({ rowCount: 1 });

    const generation = await AiEmailRepository.saveGenerationVersion({
      organizationId: '11111111-1111-1111-1111-111111111111',
      projectId: 'p1',
      generationType: 'full',
      prompt: 'Design a quiet spring campaign email.',
      creativeBrief: { campaignTitle: 'Spring' } as never,
      copyDeck: {
        subjectLine: 'Quiet spring pieces',
        preheaderText: 'A soft open for the season ahead.',
        sections: [],
      },
      generatedAssets: {},
      tsxSource: 'export default function GeneratedEmail(){return null}',
      compiledHtml: '<html></html>',
      plainText: 'Quiet spring',
      qaReport: { passed: true, score: 90, issues: [], summary: 'Looks good.' },
      metrics: { attempts: 1 },
    });

    expect(generation.version_number).toBe(1);
    expect(query.mock.calls.some((call) => String(call[0]).includes('BEGIN'))).toBe(false);
    expect(String(query.mock.calls[1]?.[0])).toContain('engage.ai_email_generations');
  });
});
