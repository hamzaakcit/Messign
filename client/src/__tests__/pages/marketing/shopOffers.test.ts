import { describe, expect, it } from 'vitest';
import { offerMatchesShop, shopOfferRows } from '@/pages/marketing/lib/shopOffers';
import { contentSetupFor } from '@/pages/marketing/lib/contentTenant';
import type { ContentItem } from '@/lib/marketingApi';

function item(partial: Partial<ContentItem> & Pick<ContentItem, 'id'>): ContentItem {
  return {
    organization_id: null,
    campaign_id: null,
    title: partial.title ?? partial.id,
    body: null,
    type: 'social',
    channel: null,
    status: 'draft',
    created_by: null,
    created_at: '2026-11-14T00:00:00.000Z',
    updated_at: '2026-11-14T00:00:00.000Z',
    published_at: null,
    scheduled_for: null,
    ...partial,
  };
}

describe('shop offers', () => {
  it('keeps a book on Kitapyurdu and a feature on Messign', () => {
    const book = 'product: Kürk Mantolu Madonna';
    const dora = 'product: Dora';
    expect(offerMatchesShop(book, contentSetupFor('bookstore'))).toBe(true);
    expect(offerMatchesShop(book, contentSetupFor('messign'))).toBe(false);
    expect(offerMatchesShop(dora, contentSetupFor('florist'))).toBe(false);
    expect(offerMatchesShop(dora, contentSetupFor('bookstore'))).toBe(false);
    expect(offerMatchesShop(dora, contentSetupFor('messign'))).toBe(true);
  });

  it('joins the instagram child and names the step', () => {
    const rows = shopOfferRows(
      [
        item({
          id: 'offer-1',
          content_type: 'offer',
          title: 'Window',
          user_brief: 'product: Kürk Mantolu Madonna\nprice: ₺189',
          created_at: '2026-11-14T02:00:00.000Z',
        }),
        item({
          id: 'ig-1',
          parent_content_id: 'offer-1',
          channel: 'instagram',
          body: 'In the window',
          image_url: 'https://cdn.example/book.jpg',
        }),
      ],
      contentSetupFor('bookstore'),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.product).toBe('Kürk Mantolu Madonna');
    expect(rows[0]?.price).toBe('₺189');
    expect(rows[0]?.step).toBe('Ready for review');
    expect(rows[0]?.stage).toBe('progress');
    expect(rows[0]?.child?.id).toBe('ig-1');
  });

  it('carries the campaign name from the offer row, and none when the offer is not in one', () => {
    const setup = contentSetupFor('bookstore');
    const brief = 'product: Kürk Mantolu Madonna';
    const rows = shopOfferRows([
      item({ id: 'in-campaign', content_type: 'offer', user_brief: brief, campaign_id: 'c-1', campaign_name: 'Window week' }),
      item({ id: 'alone', content_type: 'offer', user_brief: brief }),
    ], setup);
    const byId = Object.fromEntries(rows.map((r) => [r.offer.id, r]));
    expect(byId['in-campaign']).toMatchObject({ campaignId: 'c-1', campaignName: 'Window week' });
    expect(byId.alone).toMatchObject({ campaignId: null, campaignName: null });
  });

  it('takes the status from the post, not the offer row, and falls back to the email child', () => {
    const offer = item({ id: 'o', content_type: 'offer', user_brief: 'product: Kürk Mantolu Madonna', status: 'draft' });
    const approvedPost = item({ id: 'ig', parent_content_id: 'o', channel: 'instagram', status: 'approved', body: 'x', image_url: 'y' });
    expect(shopOfferRows([offer, approvedPost], contentSetupFor('bookstore'))[0]).toMatchObject({ step: 'Approved', stage: 'approved' });
    const reviewEmail = item({ id: 'em', parent_content_id: 'o', channel: 'email', status: 'in_review', body: 'SUBJECT: x' });
    expect(shopOfferRows([offer, reviewEmail], contentSetupFor('bookstore'))[0]).toMatchObject({
      step: 'In review',
      stage: 'review',
      child: { id: 'em' },
      emailChild: { id: 'em' },
    });
  });

  it('keeps the email child when Instagram is also present', () => {
    const offer = item({ id: 'o', content_type: 'offer', user_brief: 'product: Kürk Mantolu Madonna', status: 'draft' });
    const ig = item({ id: 'ig', parent_content_id: 'o', channel: 'instagram', body: 'post', image_url: 'https://cdn.example/a.jpg' });
    const em = item({
      id: 'em',
      parent_content_id: 'o',
      channel: 'email',
      body: 'hello',
      body_html: '<html><body>hi</body></html>',
      body_design: { generatorSource: 'ai-email-studio', ai_email_project_id: 'p1' },
    });
    const row = shopOfferRows([offer, ig, em], contentSetupFor('bookstore'))[0];
    expect(row?.child?.id).toBe('ig');
    expect(row?.emailChild?.id).toBe('em');
    expect(row?.step).toBe('Ready for review');
  });
});
