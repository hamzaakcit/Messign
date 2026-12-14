/**
 * Generates and permanently stores Email Studio image slot assets.
 */
import sharp from 'sharp';
import type { ImageGenerationInput } from '../../../dal/marketing/instagramTypes.js';
import {
  buildEmailAssetStorageKey,
  generateImage,
  uploadToStorage,
} from '../../../services/marketing/publishing/imageService/index.js';
import type { CreativeBrief, ImageSlotSpec } from '../schemas/index.js';

export interface ResolvedEmailAsset {
  publicUrl: string;
  altText: string;
  width: number;
  height: number;
  slotId: string;
  storageKey: string;
}

export type EmailAssetMap = Record<string, ResolvedEmailAsset>;

export interface VisualDirectorInput {
  organizationId: string;
  projectId: string;
  brief: CreativeBrief;
}

function resolutionForSlot(slot: ImageSlotSpec): NonNullable<ImageGenerationInput['resolution']> {
  switch (slot.aspectRatio) {
    case '16:9':
      return '1920x1080';
    case '3:4':
      return '1080x1350';
    case '4:3':
      return '1920x1080';
    case '1:1':
    default:
      return '1080x1080';
  }
}

function styleForPurpose(purpose: ImageSlotSpec['purpose']): NonNullable<ImageGenerationInput['style_preset']> {
  switch (purpose) {
    case 'hero-editorial':
      return 'editorial';
    case 'product-studio':
      return 'product_spotlight';
    case 'lifestyle-context':
      return 'vibrant_lifestyle';
    case 'texture-detail':
      return 'minimal_flat';
    case 'brand-mark':
      return 'modern_noir';
    default:
      return 'photoreal';
  }
}

function enrichArtDirection(slot: ImageSlotSpec, brief: CreativeBrief): string {
  return [
    slot.artDirectionPrompt.trim(),
    `Brand persona: ${brief.brandPersona}.`,
    `Aesthetic direction: ${brief.aestheticDirection}.`,
    'Composition rules: single crisp focal subject, intentional negative space, studio-quality lighting,',
    'no garbled text overlays, no watermarks, no UI chrome, no logos invented by the model,',
    'no collage, photograph or editorial still only.',
  ].join(' ');
}

async function downloadImageBuffer(url: string): Promise<Buffer> {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30_000) });
  if (!response.ok) {
    throw new Error(`Could not download generated email asset (${response.status}).`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 32) throw new Error('Generated email asset was empty.');
  return bytes;
}

async function materializeSlot(
  organizationId: string,
  projectId: string,
  brief: CreativeBrief,
  slot: ImageSlotSpec,
): Promise<ResolvedEmailAsset> {
  const prompt = enrichArtDirection(slot, brief);
  const generated = await generateImage({
    org_id: organizationId,
    content_id: projectId,
    prompt,
    resolution: resolutionForSlot(slot),
    style_preset: styleForPurpose(slot.purpose),
    email_campaign: true,
    fal_negative_prompt:
      'text overlay, watermark, logo invention, UI screenshot, collage, blurry, low-res, deformed hands',
  });

  if (!generated.success || !generated.image_url) {
    throw new Error(generated.error || `Image generation failed for slot ${slot.slotId}.`);
  }

  const sourceBuffer = await downloadImageBuffer(generated.image_url);
  const displayWidth = Math.min(600, Math.max(120, slot.targetWidthPx));
  // 2× display width for retina / high-DPI mail clients.
  const width = Math.min(1200, displayWidth * 2);
  const height = Math.round(
    width * (
      slot.aspectRatio === '16:9' ? 9 / 16
        : slot.aspectRatio === '4:3' ? 3 / 4
          : slot.aspectRatio === '3:4' ? 4 / 3
            : 1
    ),
  );
  const jpeg = await sharp(sourceBuffer, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize(width, height, { fit: 'cover', position: 'attention' })
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer();
  const storageKey = buildEmailAssetStorageKey(organizationId, projectId, 'jpg');
  const publicUrl = await uploadToStorage(jpeg, storageKey, 'image/jpeg');

  return {
    slotId: slot.slotId,
    publicUrl,
    altText: slot.altText,
    width,
    height,
    storageKey,
  };
}

/**
 * Generates selected image slots in parallel and stores permanent public URLs.
 */
export async function generateEmailAssets(input: {
  organizationId: string;
  projectId: string;
  brief: CreativeBrief;
  slots: ImageSlotSpec[];
}): Promise<EmailAssetMap> {
  if (input.slots.length === 0) return {};
  const results = await Promise.all(
    input.slots.map((slot) =>
      materializeSlot(input.organizationId, input.projectId, input.brief, slot),
    ),
  );
  return Object.fromEntries(results.map((asset) => [asset.slotId, asset]));
}

/**
 * Generates all CreativeBrief image slots in parallel and stores permanent public URLs.
 */
export async function runVisualDirectorAgent(input: VisualDirectorInput): Promise<EmailAssetMap> {
  return generateEmailAssets({
    organizationId: input.organizationId,
    projectId: input.projectId,
    brief: input.brief,
    slots: input.brief.imageSlots,
  });
}
