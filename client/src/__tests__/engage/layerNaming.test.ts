import { describe, expect, it } from 'vitest';
import { autoLayerName } from '../../engage/popupEditor/layerNaming.js';

describe('autoLayerName (Phase 8D.4B)', () => {
  it('appends a trimmed content excerpt for a type with a mapped content prop', () => {
    expect(autoLayerName('heading', 'Heading', { text: 'Summer Sale' })).toBe('Heading — Summer Sale');
    expect(autoLayerName('button', 'Button', { label: 'Shop Now' })).toBe('Button — Shop Now');
    expect(autoLayerName('coupon_code', 'Coupon Code', { code: 'SAVE10' })).toBe('Coupon Code — SAVE10');
  });

  it('falls back to the plain type label when content is empty, whitespace-only, or missing', () => {
    expect(autoLayerName('heading', 'Heading', { text: '' })).toBe('Heading');
    expect(autoLayerName('heading', 'Heading', { text: '   ' })).toBe('Heading');
    expect(autoLayerName('heading', 'Heading', {})).toBe('Heading');
  });

  it('falls back to the plain type label when content exactly matches it (an untouched default adds no information)', () => {
    expect(autoLayerName('heading', 'Heading', { text: 'Heading' })).toBe('Heading');
    expect(autoLayerName('step', 'Step', { title: 'step' })).toBe('Step');
  });

  it('falls back to the plain type label for a type with no mapped content prop', () => {
    expect(autoLayerName('container', 'Container', {})).toBe('Container');
    expect(autoLayerName('divider', 'Divider', {})).toBe('Divider');
  });

  it('truncates a long excerpt with an ellipsis rather than overflowing the row', () => {
    const name = autoLayerName('text', 'Text', { text: 'This is a very long piece of body copy that goes well past the limit' });
    expect(name.startsWith('Text — ')).toBe(true);
    expect(name.length).toBeLessThan('Text — This is a very long piece of body copy that goes well past the limit'.length);
    expect(name.endsWith('…')).toBe(true);
  });

  it('ignores a non-string content value rather than throwing', () => {
    expect(autoLayerName('countdown', 'Countdown', { endsAt: 123 as unknown as string })).toBe('Countdown');
  });
});
