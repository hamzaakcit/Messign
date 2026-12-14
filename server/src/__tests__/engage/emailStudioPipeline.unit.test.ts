import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('../../services/ai/gateway.js', () => ({
  callModelSafe: vi.fn(),
  // ADR-002: engage imports these via gateway, not llmGateway.
  LLM_TIER: { COMPLEX: 'complex', FAST: 'fast' },
  generateResponse: vi.fn(),
}));

vi.mock('../../services/ai/llmGateway.js', () => ({
  LLM_TIER: { COMPLEX: 'complex', FAST: 'fast' },
  generateResponse: vi.fn(),
}));

vi.mock('../../services/marketing/publishing/imageService/index.js', () => ({
  generateImage: vi.fn(),
  uploadToStorage: vi.fn(),
  buildEmailAssetStorageKey: vi.fn(() => 'org/email/project_1.png'),
}));

import { callModelSafe, generateResponse } from '../../services/ai/gateway.js';
import {
  generateImage,
  uploadToStorage,
} from '../../services/marketing/publishing/imageService/index.js';
import { runEmailStudioPipeline } from '../../engage/email-studio/agents/pipeline.orchestrator.js';
import { compileReactEmailTsx } from '../../engage/email-studio/compiler/index.js';

const hex = {
  canvasBg: '#F4F1EC',
  surfaceBg: '#FFFFFF',
  elevatedSurfaceBg: '#F7F4EF',
  primaryAccent: '#1C1917',
  primaryAccentText: '#FFFFFF',
  headingText: '#1C1917',
  bodyText: '#44403C',
  mutedText: '#78716C',
  borderHairline: '#E7E5E4',
  darkMode: {
    canvasBg: '#0C0A09',
    surfaceBg: '#1C1917',
    elevatedSurfaceBg: '#292524',
    headingText: '#FAFAF9',
    bodyText: '#D6D3D1',
    borderHairline: '#44403C',
  },
};

const brief = {
  campaignTitle: 'Spring Lookbook',
  aestheticDirection: 'editorial-luxury',
  brandPersona: 'A refined fashion house with quiet confidence.',
  palette: hex,
  typography: {
    headingFontFamily: 'Georgia, Times New Roman, serif',
    bodyFontFamily: 'Helvetica Neue, Arial, sans-serif',
    buttonBorderRadius: '2px',
  },
  imageSlots: [
    {
      slotId: 'hero_banner',
      purpose: 'hero-editorial',
      aspectRatio: '16:9',
      targetWidthPx: 600,
      artDirectionPrompt:
        'Soft morning window light on folded linen, 50mm editorial still life, shallow depth, generous negative space.',
      altText: 'Folded linen beside a ceramic cup',
    },
  ],
  sections: [
    {
      sectionId: 'header',
      layoutType: 'minimal-header-bar',
      visualNotes: 'Centered wordmark with hairline border.',
      imageSlotIds: [],
      copyRole: 'Brand recognition',
    },
    {
      sectionId: 'hero',
      layoutType: 'full-bleed-hero',
      visualNotes: 'Full-bleed image with caption card.',
      imageSlotIds: ['hero_banner'],
      copyRole: 'Seasonal mood',
    },
    {
      sectionId: 'feature',
      layoutType: 'editorial-split-50-50',
      visualNotes: '50/50 split with padding.',
      imageSlotIds: [],
      copyRole: 'Product story',
    },
    {
      sectionId: 'footer',
      layoutType: 'luxury-footer',
      visualNotes: 'Muted legal stack.',
      imageSlotIds: [],
      copyRole: 'Compliance',
    },
  ],
  signatureDesignMoves: ['Hairline borders', 'Uppercase eyebrow tracking'],
};

const copy = {
  subjectLine: 'The spring pieces we kept quiet about',
  preheaderText: 'A soft open for the season — linen, light, and one quiet offer.',
  sections: [
    { sectionId: 'header', headline: 'Maison' },
    {
      sectionId: 'hero',
      eyebrow: 'Spring 2026',
      headline: 'Quiet fabric. Clear light.',
      bodyParagraphs: ['A considered edit for slower mornings.'],
      ctaLabel: 'Shop the edit',
      ctaUrlPlaceholder: '{{campaign.primary_url}}',
      bulletPoints: [],
    },
    { sectionId: 'feature', headline: 'Why linen', bodyParagraphs: ['Breathable. Soft. Honest.'], bulletPoints: [] },
    {
      sectionId: 'footer',
      secondaryNote: 'Unsubscribe anytime: {{unsubscribe_url}}',
      bodyParagraphs: [],
      bulletPoints: [],
    },
  ],
};

const assetUrl = 'https://media.example.com/storage/v1/object/public/marketing-images/org/email/hero.png';

const validTsx = `
import { Html, Head, Body, Container, Text, Preview, Img, Button, Section } from '@react-email/components';

export default function GeneratedEmail() {
  return (
    <Html>
      <Head>
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
        <style>{\`
          @media (prefers-color-scheme: dark) {
            .dark-bg { background-color: #0C0A09 !important; }
            .dark-surface { background-color: #1C1917 !important; }
            .dark-text { color: #FAFAF9 !important; }
            .dark-muted { color: #D6D3D1 !important; }
            .dark-border { border-color: #44403C !important; }
          }
        \`}</style>
      </Head>
      <Preview>Quiet spring edit</Preview>
      <Body className="dark-bg" style={{ backgroundColor: '#F4F1EC', margin: 0 }}>
        <Container className="dark-surface" style={{ maxWidth: '600px', margin: '0 auto', backgroundColor: '#FFFFFF', padding: '36px 32px' }}>
          <Section style={{ paddingBottom: '40px' }}>
            <Img src="${assetUrl}" width="600" alt="Folded linen beside a ceramic cup" />
            <Text className="dark-text" style={{ fontSize: '34px', lineHeight: '1.12', color: '#1C1917' }}>Quiet fabric. Clear light.</Text>
            <Button href="{{campaign.primary_url}}" style={{ padding: '16px 34px', backgroundColor: '#1C1917', color: '#FFFFFF' }}>Shop the edit</Button>
            <Text className="dark-muted" style={{ fontSize: '12px', color: '#78716C' }}>
              <a href="{{unsubscribe_url}}">Unsubscribe</a>
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}
`;

describe('Email Studio pipeline orchestrator', () => {
  beforeEach(() => {
    vi.mocked(callModelSafe).mockReset();
    vi.mocked(generateResponse).mockReset();
    vi.mocked(generateImage).mockReset();
    vi.mocked(uploadToStorage).mockReset();

    vi.mocked(callModelSafe).mockImplementation(async ({ messages }) => {
      const user = String(messages.find((message) => message.role === 'user')?.content ?? '');
      if (
        user.includes('Generate the complete GeneratedEmail')
        || user.includes('previous React Email TSX failed')
        || user.includes('Fix every issue')
      ) {
        return {
          choices: [{ message: { content: validTsx } }],
        } as never;
      }
      return {
        choices: [{ message: { content: JSON.stringify(brief) } }],
      } as never;
    });

    vi.mocked(generateResponse).mockImplementation(async (config) => {
      if (config.tier === 'complex') {
        return {
          content: JSON.stringify(copy),
          toolCalls: [],
          usage: {},
          provider: 'anthropic',
          model: 'test',
        };
      }
      return {
        content: JSON.stringify({
          brandAlignmentScore: 92,
          copyClarityScore: 90,
          issuesFound: [],
        }),
        toolCalls: [],
        usage: {},
        provider: 'groq',
        model: 'test',
      };
    });

    vi.mocked(generateImage).mockResolvedValue({
      success: true,
      image_url: assetUrl,
      storage_key: 'tmp.png',
      metadata: {
        model: 'test',
        resolution: '1920x1080',
        retries: 0,
        generated_at: new Date().toISOString(),
        duration_ms: 1,
      },
    });
    vi.mocked(uploadToStorage).mockResolvedValue(assetUrl);

    // Sharp needs a real raster for visual director — stub fetch for the asset URL.
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(png, { status: 200, headers: { 'content-type': 'image/png' } })),
    );
  });

  it('runs creative → parallel copy/visual → code → qa with progress events', async () => {
    const events: string[] = [];
    const result = await runEmailStudioPipeline(
      {
        organizationId: '11111111-1111-1111-1111-111111111111',
        projectId: 'spring-lookbook',
        userPrompt: 'Design a quiet spring linen campaign email for our fashion house.',
        manualContext: { brandName: 'Maison Linen', primaryColor: '#1C1917' },
      },
      (event) => {
        events.push(event.stage);
      },
    );

    expect(events).toEqual([
      'creative_director',
      'parallel_copy_visual',
      'code_architect',
      'qa_critic',
      'complete',
    ]);
    expect(result.brief.campaignTitle).toBe('Spring Lookbook');
    expect(result.copy.subjectLine).toMatch(/spring/i);
    expect(result.assets.hero_banner?.publicUrl).toBe(assetUrl);
    expect(result.html).toContain(assetUrl);
    expect(result.qa.passed).toBe(true);
    expect(result.byteSize).toBeGreaterThan(100);
  }, 30_000);

  it('compiles the fixture TSX used by the pipeline mock', async () => {
    const compiled = await compileReactEmailTsx(validTsx);
    expect(compiled.success).toBe(true);
    expect(compiled.html).toContain(assetUrl);
  });
});
