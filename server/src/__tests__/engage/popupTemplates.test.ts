import { describe, expect, it } from 'vitest';
import { asBrandLook, type BrandLook } from '../../engage/website/brandLook.js';
import { parsePopupFrequencyCaps, parsePopupTrigger } from '../../engage/website/popupCampaigns.js';
import { contrast } from '../../engage/website/popupDress.js';
import { validatePopupDesign } from '../../engage/website/popupSchema.js';
import { listPopupTemplates, POPUP_TEMPLATE_CATEGORIES } from '../../engage/website/popupTemplates.js';
import { parseAudienceRule } from '../../engage/website/pushAudience.js';

interface Node { type: string; props: Record<string, unknown>; children?: Node[] }
const nodes = (node: unknown): Node[] => [node as Node, ...((node as Node).children ?? []).flatMap(nodes)];
const at = (iso: string): Date => new Date(iso);
const both = [...listPopupTemplates({ language: 'tr' }), ...listPopupTemplates({ language: 'en' })];
const get = (id: string, options: Parameters<typeof listPopupTemplates>[0] = {}) => listPopupTemplates(options).find((t) => t.id === id)!;
const LOOK: BrandLook = asBrandLook({ background: '#fff8f0', text: '#222222', accent: '#ff8000', button: '#c8102e', buttonText: '#ffffff', corners: 'round', font: 'elegant', logoUrl: 'https://cdn.shop.com/logo.png', iconUrl: null })!;

describe('the ready-made pop-ups', () => {
  it('has the 20 templates for a goal and 10 for a day, with ids of their own', () => {
    const templates = listPopupTemplates();
    expect(POPUP_TEMPLATE_CATEGORIES.map((c) => templates.filter((t) => t.category === c).length)).toEqual([5, 5, 5, 5, 10]);
    expect(new Set(templates.map((t) => t.id)).size).toBe(30);
  });

  it('every one is a valid design with settings the server accepts, in both languages', () => {
    for (const t of both) {
      const result = validatePopupDesign(t.document);
      expect(result.ok, `${t.id}: ${result.ok ? '' : JSON.stringify(result.errors)}`).toBe(true);
      expect(parsePopupTrigger(t.trigger), t.id).toEqual(t.trigger);
      expect(parseAudienceRule(t.audienceRule), t.id).toEqual(t.audienceRule);
      expect(parsePopupFrequencyCaps(t.frequencyCaps), t.id).toEqual(t.frequencyCaps);
      // Nothing may open again and again.
      if (t.format !== 'embedded_form') expect(t.frequencyCaps.maxImpressionsPerVisitor ?? t.frequencyCaps.suppressAfterDismiss, t.id).toBeTruthy();
      expect(t.name.length * t.description.length, t.id).toBeGreaterThan(0);
    }
  });

  it('every one can be closed, except a form that is part of the page', () => {
    for (const t of both) {
      const crosses = nodes(t.document.root).filter((n) => n.type === 'close_button').length;
      expect(crosses, t.id).toBe(t.format === 'embedded_form' ? 0 : t.format === 'multi_step' ? 2 : 1);
    }
  });

  it('text can be read on its ground, in the colours of the template and in a look', () => {
    for (const t of [...both, ...listPopupTemplates({ brand: LOOK })]) {
      const walk = (node: Node, ground: string[], color: string): void => {
        const p = node.props as Record<string, string | undefined>;
        const own = node.type === 'container' && p.background ? [p.background, p.backgroundEnd ?? p.background] : ground;
        const text = p.color ?? color;
        if (['heading', 'text'].includes(node.type)) for (const g of p.background ? [p.background] : own) expect(contrast(text, g), `${t.id}: ${String(p.text)}`).toBeGreaterThanOrEqual(4.4);
        if (node.type === 'button' && p.background) expect(contrast(p.color!, p.background), `${t.id} button`).toBeGreaterThanOrEqual(4.4);
        for (const child of node.children ?? []) walk(child, own, node.type === 'container' ? text : color);
      };
      walk(t.document.root as unknown as Node, ['#ffffff'], '#000000');
    }
  });

  it('an address is only asked for next to the box that asks for permission to email it, in the language of the pop-up', () => {
    for (const t of both) {
      const all = nodes(t.document.root);
      const asks = (type: string) => all.some((n) => n.type === type);
      expect(asks('email_permission'), t.id).toBe(asks('email_field'));
      if (asks('phone_field') && !asks('email_field')) expect(all.find((n) => n.type === 'consent_checkbox')?.props, t.id).toMatchObject({ category: 'website_marketing', required: true });
      const words = JSON.stringify(t.document);
      if (t.language === 'tr') expect(words, t.id).not.toMatch(/Close|Email address|I want to|Your code/);
      else expect(words, t.id).not.toMatch(/[ığşİĞŞ]/);
    }
  });

  it('says which offers, codes and dates are only examples', () => {
    for (const t of both) {
      const all = nodes(t.document.root);
      const promises = t.category !== 'occasions' && all.some((n) => n.type === 'countdown') || all.some((n) => n.type === 'coupon_code' || /%|\d TL/.test(String(n.props.text ?? '')));
      if (promises) expect(t.check, t.id).toBeTruthy();
    }
    // The code comes with the form's thanks: no email with it is promised, because none is sent.
    expect(JSON.stringify(get('first-order-discount', { language: 'tr' }).document)).toContain('Kodunuz: HOSGELDIN10');
  });

  it('buttons open the website of the shop', () => {
    const urls = listPopupTemplates({ origin: 'https://www.shop.com' }).flatMap((t) => nodes(t.document.root))
      .flatMap((n) => { const a = n.props.action as { type?: string; url?: string } | undefined; return a?.type === 'open_url' ? [a.url] : []; });
    expect(new Set(urls)).toEqual(new Set(['https://www.shop.com/']));
    expect(JSON.stringify(get('push-optin').document)).toContain('{"type":"enable_push"}');
  });

  it('comes in the saved look of the shop, with its logo where there is room', () => {
    const plain = listPopupTemplates({ language: 'tr' });
    for (const [i, t] of listPopupTemplates({ language: 'tr', brand: LOOK }).entries()) {
      const props = t.document.root.props as Record<string, unknown>;
      expect(props, t.id).toMatchObject({ borderRadius: 24, font: 'elegant' });
      expect(['#fff8f0', '#ff8000'], t.id).toContain(props.background);
      expect(t.id).toBe(plain[i]!.id);
    }
    expect(JSON.stringify(get('email-lead-capture', { brand: LOOK }).document)).toContain(LOOK.logoUrl);
    expect(JSON.stringify(plain)).not.toContain('#fff8f0');
  });

  it('the moment and the audience fit the goal', () => {
    expect(get('exit-intent-offer').trigger).toEqual({ type: 'exit_intent' });
    expect(get('abandoned-cart').trigger).toMatchObject({ type: 'cart_abandonment' });
    expect(get('first-order-discount').audienceRule).toEqual({ new_visitors: { sinceDays: 30 } });
    expect(get('returning-customer-offer').audienceRule).toEqual({ returning_visitors: true });
    const steps = nodes(get('multi-step-promo').document.root).filter((n) => n.type === 'step');
    expect(steps.map((s) => nodes(s).some((n) => n.type === 'email_field'))).toEqual([false, true]);
  });
});

describe('shopping days', () => {
  const days = (now: string) => listPopupTemplates({ now: at(now) }).filter((t) => t.category === 'occasions');

  it('shows the next one first and the ones without a date last', () => {
    expect(days('2026-12-26T09:00:00Z').map((t) => [t.id, t.when])).toEqual([
      ['new-year', '31 December 2026'], ['valentines-day', '14 February 2027'], ['childrens-day', '23 April 2027'], ['mothers-day', '9 May 2027'],
      ['fathers-day', '20 June 2027'], ['back-to-school', 'September 2027'], ['republic-day', '29 October 2027'], ['teachers-day', '24 November 2027'],
      ['november-sale', 'November 2027'], ['bayram', undefined],
    ]);
  });

  it('a day counts until its last minute in Türkiye', () => {
    expect(days('2027-02-14T20:59:00Z')[0]).toMatchObject({ id: 'valentines-day', when: '14 February 2027' });
    expect(days('2027-02-14T21:00:00Z').find((t) => t.id === 'valentines-day')?.when).toBe('14 February 2028');
    expect(days('2026-12-31T21:30:00Z').find((t) => t.id === 'new-year')?.when).toBe('31 December 2027');
    expect(days('2027-11-20T09:00:00Z').find((t) => t.id === 'november-sale')?.when).toBe('November 2027');
  });

  it('works out the Sundays of other years', () => {
    // 2032 starts May and 2031 starts June on other weekdays.
    expect(days('2032-01-10T09:00:00Z').find((t) => t.id === 'mothers-day')?.when).toBe('9 May 2032');
    expect(days('2031-01-10T09:00:00Z').find((t) => t.id === 'fathers-day')?.when).toBe('15 June 2031');
    expect(days('2033-01-10T09:00:00Z').find((t) => t.id === 'mothers-day')?.when).toBe('8 May 2033');
  });

  it('a countdown ends in the future, and at midnight for the New Year', () => {
    const now = at('2026-12-26T09:00:00Z');
    const ends = (id: string) => nodes(get(id, { now }).document.root).find((n) => n.type === 'countdown')?.props.endsAt;
    expect(ends('new-year')).toBe('2026-12-31T21:00:00.000Z');
    expect(ends('limited-time-promo')).toBe('2026-12-28T20:59:00.000Z');
    for (const n of both.flatMap((t) => nodes(t.document.root)).filter((x) => x.type === 'countdown')) expect(Date.parse(String(n.props.endsAt))).toBeGreaterThan(Date.now());
  });
});
