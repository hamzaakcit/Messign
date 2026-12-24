import { describe, expect, it } from 'vitest';
import { parsePopupTrigger } from '../../engage/website/popupCampaigns.js';
import { validatePopupDesign } from '../../engage/website/popupSchema.js';
import { listPopupTemplates, POPUP_TEMPLATE_CATEGORIES } from '../../engage/website/popupTemplates.js';

describe('listPopupTemplates', () => {
  it('returns exactly 20 templates', () => {
    expect(listPopupTemplates()).toHaveLength(20);
  });

  it('covers all 4 categories with exactly 5 templates each', () => {
    const templates = listPopupTemplates();
    for (const category of POPUP_TEMPLATE_CATEGORIES) {
      expect(templates.filter((t) => t.category === category)).toHaveLength(5);
    }
  });

  it('has unique ids', () => {
    const ids = listPopupTemplates().map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every template document validates against the canonical popup schema', () => {
    for (const template of listPopupTemplates()) {
      const result = validatePopupDesign(template.document);
      expect(result.ok, `template "${template.id}" failed: ${!result.ok ? JSON.stringify(result.errors) : ''}`).toBe(true);
    }
  });

  it('the push opt-in template has a button that turns notifications on', () => {
    const template = listPopupTemplates().find((t) => t.id === 'push-optin')!;
    expect(JSON.stringify(template.document)).toContain('{"type":"enable_push"}');
  });

  it('every template has a non-empty name and description', () => {
    for (const template of listPopupTemplates()) {
      expect(template.name.length).toBeGreaterThan(0);
      expect(template.description.length).toBeGreaterThan(0);
    }
  });

  it('includes exactly the 20 named templates from the task brief', () => {
    const ids = new Set(listPopupTemplates().map((t) => t.id));
    const expected = [
      'newsletter-signup', 'first-order-discount', 'welcome-offer', 'email-lead-capture', 'phone-lead-capture',
      'abandoned-cart', 'exit-intent-offer', 'free-shipping-reminder', 'limited-time-promo', 'product-recommendation',
      'announcement', 'new-collection', 'product-launch', 'countdown', 'seasonal-promo',
      'returning-customer-offer', 'push-optin', 'feedback', 'survey', 'multi-step-promo',
    ];
    for (const id of expected) {
      expect(ids.has(id), `missing template "${id}"`).toBe(true);
    }
  });

  it('builds a fresh countdown deadline on every call, always in the future', () => {
    const before = Date.now();
    const templates = listPopupTemplates();

    function collect(node: unknown): unknown[] {
      const children = (node as { children?: unknown[] }).children ?? [];
      return [node, ...children.flatMap((c) => collect(c))];
    }

    const countdownNodes = templates
      .flatMap((t) => collect(t.document.root))
      .filter((n): n is { type: 'countdown'; props: { endsAt: string } } => (n as { type?: string }).type === 'countdown');
    expect(countdownNodes.length).toBeGreaterThan(0);
    for (const node of countdownNodes) {
      expect(new Date(node.props.endsAt).getTime()).toBeGreaterThan(before);
    }
  });

  it('every template that covers part of the page can be closed', () => {
    const closable = (node: unknown): boolean => {
      const n = node as { type?: string; children?: unknown[] };
      return n.type === 'close_button' || (n.children ?? []).some(closable);
    };
    // An embedded form is part of the page, so it needs no close button.
    const open = listPopupTemplates().filter((t) => t.format !== 'embedded_form' && !closable(t.document.root)).map((t) => t.id);
    expect(open).toEqual([]);
  });

  it('only the exit-intent template brings its own moment to open, and the server accepts it', () => {
    const own = listPopupTemplates().filter((t) => t.trigger);
    expect(own.map((t) => t.id)).toEqual(['exit-intent-offer']);
    expect(parsePopupTrigger(own[0]!.trigger)).toEqual({ type: 'exit_intent' });
  });

  it('the multi-step promo template uses the multi_step format with step nodes', () => {
    const template = listPopupTemplates().find((t) => t.id === 'multi-step-promo');
    expect(template?.format).toBe('multi_step');
    const children = (template?.document.root as { children?: Array<{ type: string }> }).children ?? [];
    expect(children.filter((c) => c.type === 'step')).toHaveLength(2);
  });
});
