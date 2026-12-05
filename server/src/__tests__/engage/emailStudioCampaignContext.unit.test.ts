import { describe, expect, it } from 'vitest';
import {
  CampaignContextResolver,
  ManualContextAdapter,
  toEmailManualContext,
} from '../../engage/email-studio/commerce/index.js';

describe('Email Studio commerce context', () => {
  it('normalizes manual brand and product fields', async () => {
    const adapter = new ManualContextAdapter();
    const ctx = await adapter.resolveContext({
      organizationId: '11111111-1111-1111-1111-111111111111',
      rawInput: {
        brandName: ' Maison Linen ',
        primaryColor: '#1C1917',
        productDetails: 'Stonewashed linen shirt, soft collar.',
        offerDetails: 'VIP20 for 20% off',
        toneOfVoice: 'Editorial, refined',
      },
    });

    expect(ctx.source).toBe('manual');
    expect(ctx.brandName).toBe('Maison Linen');
    expect(ctx.products).toHaveLength(1);
    expect(ctx.products[0]?.name).toBe('Maison Linen Featured Item');
    expect(ctx.products[0]?.productUrl).toBe('{{campaign.primary_url}}');
    expect(ctx.availableMergeTags).toContain('{{campaign.unsubscribe_url}}');

    const manual = toEmailManualContext(ctx);
    expect(manual?.brandName).toBe('Maison Linen');
    expect(manual?.primaryColor).toBe('#1C1917');
    expect(manual?.productDetails).toContain('Stonewashed linen shirt');
    expect(manual?.productDetails).toContain('Tone of voice: Editorial, refined');
    expect(manual?.offerDetails).toBe('VIP20 for 20% off');
  });

  it('falls back to the manual provider for unknown sources', async () => {
    const ctx = await CampaignContextResolver.resolve(
      'ikas',
      '11111111-1111-1111-1111-111111111111',
      { brandName: 'Fallback Brand' },
    );
    expect(ctx.source).toBe('manual');
    expect(ctx.brandName).toBe('Fallback Brand');
    expect(ctx.products).toEqual([]);
  });
});
