import { describe, expect, it } from 'vitest';
import {
  CopyDeckSchema,
  CreativeBriefSchema,
} from '../../engage/email-studio/schemas/index.js';

const hex = '#1A1A1A';

describe('Email Studio creative brief schemas', () => {
  it('accepts a minimal valid creative brief', () => {
    const brief = CreativeBriefSchema.parse({
      campaignTitle: 'Spring Lookbook',
      aestheticDirection: 'editorial-luxury',
      brandPersona: 'A refined fashion house with quiet confidence and tactile materials.',
      palette: {
        canvasBg: '#F4F1EC',
        surfaceBg: '#FFFFFF',
        elevatedSurfaceBg: '#F7F4EF',
        primaryAccent: '#1C1917',
        primaryAccentText: '#FFFFFF',
        headingText: hex,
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
          artDirectionPrompt:
            'Soft morning window light on folded linen, 50mm editorial still life, shallow depth, generous negative space on the right third.',
          altText: 'Folded linen beside a ceramic cup',
        },
      ],
      sections: [
        {
          sectionId: 'header',
          layoutType: 'minimal-header-bar',
          visualNotes: 'Centered wordmark with hairline bottom border and 32px vertical padding.',
          imageSlotIds: [],
          copyRole: 'Brand recognition before the story begins.',
        },
        {
          sectionId: 'hero',
          layoutType: 'full-bleed-hero',
          visualNotes: 'Full-bleed image with overlapping white caption card offset 24px from the bottom edge.',
          imageSlotIds: ['hero_banner'],
          copyRole: 'Establish seasonal mood and the primary offer.',
        },
        {
          sectionId: 'feature',
          layoutType: 'editorial-split-50-50',
          visualNotes: '50/50 split with 40px column gap simulated via cell padding; left copy, right product still.',
          imageSlotIds: [],
          copyRole: 'Explain the product story with tactile detail.',
        },
        {
          sectionId: 'footer',
          layoutType: 'luxury-footer',
          visualNotes: 'Muted legal stack, thin top border, monogram pill above social links.',
          imageSlotIds: [],
          copyRole: 'Compliance and secondary navigation.',
        },
      ],
      signatureDesignMoves: [
        'Hairline 1px borders around the hero caption card',
        'Uppercase eyebrow with 0.16em tracking above the H1',
      ],
    });

    expect(brief.aestheticDirection).toBe('editorial-luxury');
    expect(brief.imageSlots).toHaveLength(1);
  });

  it('accepts a copy deck with defaulted optional arrays', () => {
    const deck = CopyDeckSchema.parse({
      subjectLine: 'The spring pieces we kept quiet about',
      preheaderText: 'A soft open for the season — linen, light, and one quiet offer.',
      sections: [
        {
          sectionId: 'hero',
          eyebrow: 'Spring 2026',
          headline: 'Quiet fabric. Clear light.',
          ctaLabel: 'Shop the edit',
        },
      ],
    });

    expect(deck.sections[0]?.bodyParagraphs).toEqual([]);
    expect(deck.sections[0]?.ctaUrlPlaceholder).toBe('{{campaign.primary_url}}');
  });
});
