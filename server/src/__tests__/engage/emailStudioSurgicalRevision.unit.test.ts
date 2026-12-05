import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../engage/email-studio/agents/llm.js', () => ({
  callStudioJson: vi.fn(),
  callStudioModel: vi.fn(),
}));

vi.mock('../../engage/email-studio/agents/visual-director.agent.js', async () => {
  const actual = await vi.importActual<typeof import('../../engage/email-studio/agents/visual-director.agent.js')>(
    '../../engage/email-studio/agents/visual-director.agent.js',
  );
  return {
    ...actual,
    generateEmailAssets: vi.fn(),
  };
});

vi.mock('../../engage/email-studio/compiler/react-email.compiler.js', () => ({
  sanitizeTsxSource: (value: string) => value.trim(),
  compileReactEmailTsx: vi.fn(),
}));

import { callStudioJson, callStudioModel } from '../../engage/email-studio/agents/llm.js';
import { generateEmailAssets } from '../../engage/email-studio/agents/visual-director.agent.js';
import { compileReactEmailTsx } from '../../engage/email-studio/compiler/react-email.compiler.js';
import { executeSurgicalRevision } from '../../engage/email-studio/agents/surgical-revision.agent.js';
import type { CreativeBrief, CopyDeck } from '../../engage/email-studio/schemas/email-studio.schema.js';

const brief = {
  campaignTitle: 'Spring Lookbook',
  aestheticDirection: 'editorial-luxury',
  brandPersona: 'Quiet fashion house',
  palette: {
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
  },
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
      artDirectionPrompt: 'Soft linen still life with morning window light and generous negative space.',
      altText: 'Folded linen',
    },
  ],
  sections: [
    { sectionId: 'header', layoutType: 'minimal-header-bar', visualNotes: 'Hairline', imageSlotIds: [], copyRole: 'Brand' },
    { sectionId: 'hero', layoutType: 'full-bleed-hero', visualNotes: 'Bleed', imageSlotIds: ['hero_banner'], copyRole: 'Mood' },
    { sectionId: 'feature', layoutType: 'editorial-split-50-50', visualNotes: 'Split', imageSlotIds: [], copyRole: 'Story' },
    { sectionId: 'footer', layoutType: 'luxury-footer', visualNotes: 'Legal', imageSlotIds: [], copyRole: 'Footer' },
  ],
  signatureDesignMoves: ['Hairline borders', 'Tracked eyebrow'],
} satisfies CreativeBrief;

const copy = {
  subjectLine: 'Quiet spring pieces',
  preheaderText: 'A soft open for the season ahead of us.',
  sections: [
    { sectionId: 'header', headline: 'Maison', bodyParagraphs: [], bulletPoints: [], ctaUrlPlaceholder: '{{campaign.primary_url}}' },
    {
      sectionId: 'hero',
      headline: 'Quiet fabric',
      bodyParagraphs: ['A considered edit.'],
      bulletPoints: [],
      ctaLabel: 'Shop the edit',
      ctaUrlPlaceholder: '{{campaign.primary_url}}',
    },
    { sectionId: 'feature', headline: 'Why linen', bodyParagraphs: [], bulletPoints: [], ctaUrlPlaceholder: '{{campaign.primary_url}}' },
    { sectionId: 'footer', secondaryNote: 'Unsubscribe', bodyParagraphs: [], bulletPoints: [], ctaUrlPlaceholder: '{{campaign.primary_url}}' },
  ],
} satisfies CopyDeck;

describe('executeSurgicalRevision', () => {
  beforeEach(() => {
    vi.mocked(callStudioJson).mockReset();
    vi.mocked(callStudioModel).mockReset();
    vi.mocked(generateEmailAssets).mockReset();
    vi.mocked(compileReactEmailTsx).mockReset();
  });

  it('regenerates only requested slots and self-heals TSX once', async () => {
    const updatedBrief = {
      ...brief,
      imageSlots: [
        {
          ...brief.imageSlots[0]!,
          artDirectionPrompt: 'Dramatic side light on charcoal linen, tighter crop, richer shadow depth for urgency.',
        },
      ],
    };

    // 1) revision plan  2) attempt-2 LLM patch JSON (ignored once compile still fails)
    vi.mocked(callStudioJson)
      .mockResolvedValueOnce({
        needsVisualRegeneration: true,
        slotIdsToRegenerate: ['hero_banner'],
        updatedBrief,
        updatedCopyDeck: {
          ...copy,
          sections: copy.sections.map((section) =>
            section.sectionId === 'hero'
              ? { ...section, headline: 'Darker linen. Clear intent.' }
              : section,
          ),
        },
        architectInstructions: 'Update the hero headline and swap the hero image URL. Keep footer and feature intact.',
      })
      .mockResolvedValueOnce({
        replacements: [{ find: 'GeneratedEmail', replace: 'GeneratedEmail' }],
      });

    vi.mocked(generateEmailAssets).mockResolvedValue({
      hero_banner: {
        slotId: 'hero_banner',
        publicUrl: 'https://media.example.com/email/hero-v2.png',
        altText: 'Folded linen',
        width: 600,
        height: 338,
        storageKey: 'org/email/hero-v2.png',
      },
    });

    // Attempt 3 full rewrite (callStudioModel only runs on the third compile pass).
    vi.mocked(callStudioModel).mockResolvedValueOnce(
      'export default function GeneratedEmail(){ return null }',
    );

    vi.mocked(compileReactEmailTsx)
      .mockResolvedValueOnce({ success: false, warnings: ['FORBIDDEN_CSS'], error: 'lint failed' })
      .mockResolvedValueOnce({ success: false, warnings: ['FORBIDDEN_CSS'], error: 'lint failed again' })
      .mockResolvedValueOnce({
        success: true,
        warnings: [],
        html: [
          '<html><head><meta name="color-scheme" content="light dark" />',
          '<style>@media (prefers-color-scheme: dark){.dark-bg{background:#000}}</style></head>',
          '<body><img src="https://media.example.com/email/hero-v2.png" alt="Folded linen" />',
          '<a href="{{unsubscribe_url}}">Unsubscribe</a></body></html>',
        ].join(''),
        plainText: 'Quiet fabric. Clear light. Shop the edit. Unsubscribe: {{unsubscribe_url}}',
        byteSize: 280,
      });

    const result = await executeSurgicalRevision({
      organizationId: '11111111-1111-1111-1111-111111111111',
      projectId: 'spring',
      tenantId: '11111111-1111-1111-1111-111111111111',
      revisionPrompt: 'Make the hero darker and more urgent.',
      targetSectionId: 'hero',
      currentBrief: brief,
      currentCopyDeck: copy,
      currentAssets: {
        hero_banner: {
          slotId: 'hero_banner',
          publicUrl: 'https://media.example.com/email/hero-v1.png',
          altText: 'Folded linen',
          width: 600,
          height: 338,
          storageKey: 'org/email/hero-v1.png',
        },
      },
      currentTsxSource: 'export default function GeneratedEmail(){ return null }',
    });

    expect(generateEmailAssets).toHaveBeenCalledWith(expect.objectContaining({
      slots: [expect.objectContaining({ slotId: 'hero_banner' })],
    }));
    expect(result.generatedAssets.hero_banner?.publicUrl).toContain('hero-v2');
    expect(result.compileAttempts).toBe(3);
    expect(result.compiledHtml).toContain('<html>');
    expect(callStudioModel).toHaveBeenCalledTimes(1);
  });
});
