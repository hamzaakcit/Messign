/**
 * Commerce context adapters: normalize manual UI / future TG Max, Ikas, IdeaSoft feeds
 * into a single campaign context for Email Studio agents.
 */
import type { EmailManualContext } from '../schemas/email-studio.schema.js';

export interface NormalizedProductItem {
  sku?: string;
  name: string;
  description?: string;
  priceFormatted?: string;
  compareAtPriceFormatted?: string;
  /** If present from a catalog API, VisualDirector can reuse or enhance it. */
  existingImageUrl?: string;
  productUrl: string;
  highlights?: string[];
}

export interface NormalizedCampaignContext {
  source: 'manual' | 'tg_max' | 'ikas' | 'ideasoft';
  brandName?: string;
  logoUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  toneOfVoice?: string;
  targetAudience?: string;
  offerDetails?: string;
  products: NormalizedProductItem[];
  availableMergeTags: string[];
}

export interface CommerceContextProvider {
  readonly sourceName: NormalizedCampaignContext['source'];
  resolveContext(params: {
    organizationId: string;
    rawInput: Record<string, unknown>;
  }): Promise<NormalizedCampaignContext>;
}

const DEFAULT_MERGE_TAGS = [
  '{{customer.first_name}}',
  '{{customer.last_name}}',
  '{{campaign.primary_url}}',
  '{{campaign.unsubscribe_url}}',
] as const;

function asTrimmedString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Active Phase 1–4 provider: normalizes manual UI inputs (or empty autonomous mode).
 */
export class ManualContextAdapter implements CommerceContextProvider {
  readonly sourceName = 'manual' as const;

  async resolveContext(params: {
    organizationId: string;
    rawInput: Record<string, unknown>;
  }): Promise<NormalizedCampaignContext> {
    const raw = params.rawInput || {};
    const productDetails = asTrimmedString(raw.productDetails) ?? '';
    const brandName = asTrimmedString(raw.brandName);

    const products: NormalizedProductItem[] = productDetails
      ? [
          {
            name: brandName ? `${brandName} Featured Item` : 'Featured Product',
            description: productDetails,
            productUrl: '{{campaign.primary_url}}',
          },
        ]
      : [];

    return {
      source: 'manual',
      brandName,
      logoUrl: asTrimmedString(raw.logoUrl),
      primaryColor: asTrimmedString(raw.primaryColor),
      secondaryColor: asTrimmedString(raw.secondaryColor),
      toneOfVoice: asTrimmedString(raw.toneOfVoice),
      targetAudience: asTrimmedString(raw.targetAudience),
      offerDetails: asTrimmedString(raw.offerDetails),
      products,
      availableMergeTags: [...DEFAULT_MERGE_TAGS],
    };
  }
}

/**
 * Registry for future TG Max, Ikas, and IdeaSoft API connectors.
 */
export class CampaignContextResolver {
  private static providers = new Map<NormalizedCampaignContext['source'], CommerceContextProvider>([
    ['manual', new ManualContextAdapter()],
  ]);

  /**
   * Registers or replaces a commerce context provider for a source.
   */
  static registerProvider(provider: CommerceContextProvider): void {
    this.providers.set(provider.sourceName, provider);
  }

  /**
   * Resolves a normalized campaign context for the given source (falls back to manual).
   */
  static async resolve(
    source: NormalizedCampaignContext['source'],
    organizationId: string,
    rawInput: Record<string, unknown>,
  ): Promise<NormalizedCampaignContext> {
    const provider = this.providers.get(source) ?? this.providers.get('manual');
    if (!provider) {
      throw new Error('Manual commerce context provider is not registered.');
    }
    return provider.resolveContext({ organizationId, rawInput });
  }
}

/**
 * Flattens a normalized commerce context into EmailManualContext for existing agents.
 */
export function toEmailManualContext(ctx: NormalizedCampaignContext): EmailManualContext | undefined {
  const productBlock =
    ctx.products.length > 0
      ? ctx.products
          .map((product, index) => {
            const lines = [`${index + 1}. ${product.name}`];
            if (product.sku) lines.push(`SKU: ${product.sku}`);
            if (product.priceFormatted) lines.push(`Price: ${product.priceFormatted}`);
            if (product.compareAtPriceFormatted) {
              lines.push(`Compare-at: ${product.compareAtPriceFormatted}`);
            }
            if (product.description) lines.push(product.description);
            if (product.highlights && product.highlights.length > 0) {
              lines.push(`Highlights: ${product.highlights.join('; ')}`);
            }
            lines.push(`Product URL / merge tag: ${product.productUrl}`);
            if (product.existingImageUrl) {
              lines.push(`Catalog image URL: ${product.existingImageUrl}`);
            }
            return lines.join('\n');
          })
          .join('\n\n')
      : undefined;

  const extras: string[] = [];
  if (ctx.toneOfVoice) extras.push(`Tone of voice: ${ctx.toneOfVoice}`);
  if (ctx.secondaryColor) extras.push(`Secondary brand color: ${ctx.secondaryColor}`);
  if (ctx.availableMergeTags.length > 0) {
    extras.push(`Available merge tags: ${ctx.availableMergeTags.join(', ')}`);
  }

  const productDetails = [productBlock, extras.join('\n')].filter(Boolean).join('\n\n') || undefined;
  const logoUrl = ctx.logoUrl?.startsWith('https://') ? ctx.logoUrl : undefined;
  const primaryColor =
    ctx.primaryColor && /^#[0-9A-Fa-f]{6}$/.test(ctx.primaryColor) ? ctx.primaryColor : undefined;

  const manual: EmailManualContext = {
    ...(ctx.brandName ? { brandName: ctx.brandName } : {}),
    ...(logoUrl ? { logoUrl } : {}),
    ...(primaryColor ? { primaryColor } : {}),
    ...(productDetails ? { productDetails } : {}),
    ...(ctx.offerDetails ? { offerDetails: ctx.offerDetails } : {}),
    ...(ctx.targetAudience ? { targetAudience: ctx.targetAudience } : {}),
  };

  return Object.keys(manual).length > 0 ? manual : undefined;
}

/**
 * Resolves raw brand-context JSON through the commerce registry into EmailManualContext.
 */
export async function resolveEmailManualContext(params: {
  organizationId: string;
  source?: NormalizedCampaignContext['source'];
  rawInput?: Record<string, unknown>;
}): Promise<{
  campaignContext: NormalizedCampaignContext;
  manualContext: EmailManualContext | undefined;
}> {
  const campaignContext = await CampaignContextResolver.resolve(
    params.source ?? 'manual',
    params.organizationId,
    params.rawInput ?? {},
  );
  return {
    campaignContext,
    manualContext: toEmailManualContext(campaignContext),
  };
}
