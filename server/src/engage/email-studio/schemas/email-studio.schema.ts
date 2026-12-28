/**
 * Creative brief, copy deck, and generation input contracts for AI Email Studio.
 */
import { z, webUrl } from '../../../utils/zod.js';

export const AestheticDirectionEnum = z.enum([
  'editorial-luxury',
  'modern-minimalist',
  'bold-commercial',
  'warm-artisanal',
  'sleek-tech-saas',
]);

const HexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

export const ColorPaletteSchema = z.object({
  canvasBg: HexColor.describe('Outer email body background'),
  surfaceBg: HexColor.describe('Main 600px container background'),
  elevatedSurfaceBg: HexColor.describe('Secondary card / callout background'),
  primaryAccent: HexColor.describe('Primary CTA & key brand highlight'),
  primaryAccentText: HexColor.describe('Text color inside primary CTA'),
  headingText: HexColor.describe('High-contrast H1/H2 color'),
  bodyText: HexColor.describe('Readable body copy color'),
  mutedText: HexColor.describe('Eyebrows, captions, footer legal'),
  borderHairline: HexColor.describe('1px structural dividers'),
  darkMode: z.object({
    canvasBg: HexColor,
    surfaceBg: HexColor,
    elevatedSurfaceBg: HexColor,
    headingText: HexColor,
    bodyText: HexColor,
    borderHairline: HexColor,
  }),
});

export const TypographySystemSchema = z.object({
  headingFontFamily: z
    .string()
    .describe('Web-safe or Google Font with clean fallback stack'),
  bodyFontFamily: z.string(),
  buttonBorderRadius: z.enum(['0px', '2px', '6px', '10px', '999px']),
});

export const ImageSlotSpecSchema = z.object({
  slotId: z.string().describe('Unique identifier referenced in sections'),
  purpose: z.enum(['hero-editorial', 'product-studio', 'lifestyle-context', 'texture-detail', 'brand-mark']),
  aspectRatio: z.enum(['16:9', '4:3', '1:1', '3:4']),
  targetWidthPx: z.number().int().min(120).max(600),
  artDirectionPrompt: z
    .string()
    .min(30)
    .describe('Studio photography or editorial art direction prompt in English'),
  altText: z.string().min(5),
});

export const EmailSectionBlueprintSchema = z.object({
  sectionId: z.string(),
  layoutType: z.enum([
    'minimal-header-bar',
    'full-bleed-hero',
    'editorial-split-50-50',
    'asymmetric-feature-40-60',
    'two-column-product-grid',
    'single-spotlight-card',
    'social-proof-quote',
    'offer-urgency-banner',
    'luxury-footer',
  ]),
  visualNotes: z.string().describe('Spacing, border, alignment, and signature design moves'),
  imageSlotIds: z.array(z.string()),
  copyRole: z.string().describe('Narrative or conversion job for this section'),
});

export const CreativeBriefSchema = z.object({
  campaignTitle: z.string(),
  aestheticDirection: AestheticDirectionEnum,
  brandPersona: z.string().describe('Brand identity summary in English'),
  palette: ColorPaletteSchema,
  typography: TypographySystemSchema,
  imageSlots: z.array(ImageSlotSpecSchema).min(1).max(5),
  sections: z.array(EmailSectionBlueprintSchema).min(4).max(9),
  signatureDesignMoves: z
    .array(z.string())
    .min(2)
    .describe('Concrete visual craft details beyond standard templates'),
});

export const SectionCopySchema = z.object({
  sectionId: z.string(),
  eyebrow: z.string().optional(),
  headline: z.string().optional(),
  subheadline: z.string().optional(),
  bodyParagraphs: z.array(z.string()).default([]),
  bulletPoints: z.array(z.string()).default([]),
  ctaLabel: z.string().optional(),
  ctaUrlPlaceholder: z.string().default('{{campaign.primary_url}}'),
  secondaryNote: z.string().optional(),
});

export const CopyDeckSchema = z.object({
  subjectLine: z.string().min(10).max(90),
  preheaderText: z.string().min(15).max(140),
  sections: z.array(SectionCopySchema),
});

export const EmailManualContextSchema = z.object({
  brandName: z.string().min(1).max(120).optional(),
  logoUrl: webUrl().optional(),
  primaryColor: HexColor.optional(),
  productDetails: z.string().max(4000).optional(),
  offerDetails: z.string().max(4000).optional(),
  targetAudience: z.string().max(1000).optional(),
});

export const EmailGenerationInputSchema = z.object({
  organizationId: z.guid(),
  projectId: z.string().min(1).max(64),
  userPrompt: z.string().trim().min(12).max(8000),
  manualContext: EmailManualContextSchema.optional(),
  /** Raw brand/product payload for CampaignContextResolver (manual / future commerce APIs). */
  brandContextRaw: z.record(z.string(), z.unknown()).optional(),
  contextSource: z.enum(['manual', 'tg_max', 'ikas', 'ideasoft']).optional(),
  tenantId: z.string().min(1).optional(),
  /** Customer-facing copy locale. Art direction prompts stay English. */
  language: z.enum(['en', 'tr']).optional(),
});

export type AestheticDirection = z.infer<typeof AestheticDirectionEnum>;
export type ColorPalette = z.infer<typeof ColorPaletteSchema>;
export type TypographySystem = z.infer<typeof TypographySystemSchema>;
export type ImageSlotSpec = z.infer<typeof ImageSlotSpecSchema>;
export type EmailSectionBlueprint = z.infer<typeof EmailSectionBlueprintSchema>;
export type CreativeBrief = z.infer<typeof CreativeBriefSchema>;
export type SectionCopy = z.infer<typeof SectionCopySchema>;
export type CopyDeck = z.infer<typeof CopyDeckSchema>;
export type EmailManualContext = z.infer<typeof EmailManualContextSchema>;
export type EmailGenerationInput = z.infer<typeof EmailGenerationInputSchema>;
