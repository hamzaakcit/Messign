import { describe, expect, it } from 'vitest';
import { rewriteEngageMergeTags } from '../../engage/email-studio/exportMergeTags.js';

describe('rewriteEngageMergeTags', () => {
  it('maps Studio/agent tags onto Engage template grammar', () => {
    const html = [
      '<a href="{{campaign.primary_url}}">Shop</a>',
      'Hi {{customer.first_name}},',
      '<a href="{{campaign.unsubscribe_url}}">Unsub</a>',
      '<a href="{{unsubscribe_url}}">Keep</a>',
    ].join(' ');

    expect(rewriteEngageMergeTags(html)).toBe(
      [
        '<a href="{{payload.primary_url}}">Shop</a>',
        'Hi {{name}},',
        '<a href="{{unsubscribe_url}}">Unsub</a>',
        '<a href="{{unsubscribe_url}}">Keep</a>',
      ].join(' '),
    );
  });
});
