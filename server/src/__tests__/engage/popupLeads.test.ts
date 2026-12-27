import { describe, expect, it } from 'vitest';
import { WebsiteError } from '../../engage/website/errors.js';
import { leadSpecFor, validateLeadFields } from '../../engage/website/popupLeads.js';
import { POPUP_SCHEMA_VERSION, type PopupDesignDocument } from '../../engage/website/popupSchema.js';

/** Pure unit coverage for Phase 8H's field-allow-list extraction and submission validation — no database
 * needed. The integration test covers the full submit → dedup → profile-match flow these feed into. */

function doc(children: PopupDesignDocument['root']['children']): PopupDesignDocument {
  return { schemaVersion: POPUP_SCHEMA_VERSION, root: { id: 'root', type: 'container', props: {}, children } };
}

describe('leadSpecFor', () => {
  it('finds nothing in a document with no field or consent_checkbox nodes', () => {
    expect(leadSpecFor(doc([{ id: 'h1', type: 'heading', props: { text: 'Hi' } }]))).toEqual({ fields: [], consents: [], permission: null });
  });

  it('collects input_field/email_field/phone_field/checkbox by name and required, wherever nested', () => {
    const spec = leadSpecFor(doc([
      {
        id: 'form1', type: 'form', props: { submitAction: { type: 'submit_form' } },
        children: [
          { id: 'f1', type: 'email_field', props: { name: 'email', label: 'Email', required: true } },
          { id: 'f2', type: 'input_field', props: { name: 'first_name', label: 'First name' } },
          { id: 'f3', type: 'phone_field', props: { name: 'phone', label: 'Phone' } },
          { id: 'f4', type: 'checkbox', props: { name: 'subscribe', label: 'Subscribe', required: false } },
        ],
      },
    ]));
    expect(spec.fields).toEqual([
      { name: 'email', type: 'email_field', required: true },
      { name: 'first_name', type: 'input_field', required: false },
      { name: 'phone', type: 'phone_field', required: false },
      { name: 'subscribe', type: 'checkbox', required: false },
    ]);
    expect(spec.consents).toEqual([]);
  });

  it('collects consent_checkbox nodes by category, never by a "name" prop (it has none)', () => {
    const spec = leadSpecFor(doc([
      { id: 'c1', type: 'consent_checkbox', props: { category: 'website_marketing', label: 'OK to contact me', required: true } },
      { id: 'c2', type: 'consent_checkbox', props: { category: 'analytics', label: 'Analytics' } },
    ]));
    expect(spec.fields).toEqual([]);
    expect(spec.consents).toEqual([
      { category: 'website_marketing', required: true },
      { category: 'analytics', required: false },
    ]);
  });

  it('ignores a consent_checkbox whose category is not one of the real website categories', () => {
    const spec = leadSpecFor(doc([{ id: 'c1', type: 'consent_checkbox', props: { category: 'sms', label: 'Text me' } }]));
    expect(spec.consents).toEqual([]);
  });

  it('ignores a field node whose name is missing or not a string', () => {
    const spec = leadSpecFor(doc([{ id: 'f1', type: 'input_field', props: { label: 'No name' } }]));
    expect(spec.fields).toEqual([]);
  });
});

describe('validateLeadFields', () => {
  const emailField = { name: 'email', type: 'email_field' as const, required: true };
  const nameField = { name: 'first_name', type: 'input_field' as const, required: false };
  const subscribeCheckbox = { name: 'subscribe', type: 'checkbox' as const, required: false };
  const requiredConsent = { category: 'website_marketing', required: true };

  it('accepts a submission with exactly the allowed fields', () => {
    const result = validateLeadFields({ fields: [emailField, nameField], consents: [], permission: null }, { email: 'Shopper@Example.com', first_name: ' Ada ' });
    expect(result.email).toBe('shopper@example.com');
    expect(result.values.email).toBe('shopper@example.com');
    expect(result.values.first_name).toBe('Ada');
    expect(result.phone).toBeNull();
  });

  it('rejects a key that is not in the spec at all', () => {
    expect(() => validateLeadFields({ fields: [nameField], consents: [], permission: null }, { not_a_real_field: 'x' })).toThrow(WebsiteError);
  });

  it('rejects a missing required field', () => {
    expect(() => validateLeadFields({ fields: [emailField], consents: [], permission: null }, {})).toThrow(WebsiteError);
  });

  it('allows a missing optional field, and omits it from the result rather than inventing a value', () => {
    const result = validateLeadFields({ fields: [nameField], consents: [], permission: null }, {});
    expect(result.values).toEqual({});
  });

  it('rejects an invalid email address for an email_field, even when present', () => {
    expect(() => validateLeadFields({ fields: [emailField], consents: [], permission: null }, { email: 'not-an-email' })).toThrow(WebsiteError);
  });

  it('normalizes a phone_field value and surfaces it as `phone`', () => {
    const phoneField = { name: 'phone', type: 'phone_field' as const, required: false };
    const result = validateLeadFields({ fields: [phoneField], consents: [], permission: null }, { phone: '0532 123 45 67' });
    expect(result.phone).toMatch(/^\+90/);
    expect(result.values.phone).toBe(result.phone);
  });

  it('rejects a non-boolean checkbox value', () => {
    expect(() => validateLeadFields({ fields: [subscribeCheckbox], consents: [], permission: null }, { subscribe: 'yes' })).toThrow(WebsiteError);
  });

  it('accepts checkbox=false for an optional checkbox', () => {
    const result = validateLeadFields({ fields: [subscribeCheckbox], consents: [], permission: null }, { subscribe: false });
    expect(result.values.subscribe).toBe(false);
  });

  it('rejects a required checkbox submitted as false', () => {
    const required = { name: 'subscribe', type: 'checkbox' as const, required: true };
    expect(() => validateLeadFields({ fields: [required], consents: [], permission: null }, { subscribe: false })).toThrow(WebsiteError);
  });

  it('rejects a text field over the max length', () => {
    const longField = { name: 'first_name', type: 'input_field' as const, required: false };
    expect(() => validateLeadFields({ fields: [longField], consents: [], permission: null }, { first_name: 'x'.repeat(301) })).toThrow(WebsiteError);
  });

  it('rejects a required consent_checkbox submitted as false', () => {
    expect(() => validateLeadFields({ fields: [], consents: [requiredConsent], permission: null }, { 'consent_website_marketing': false })).toThrow(WebsiteError);
  });

  it('accepts a required consent_checkbox submitted as true, keyed consent_<category>', () => {
    const result = validateLeadFields({ fields: [], consents: [requiredConsent], permission: null }, { 'consent_website_marketing': true });
    expect(result.values.consent_website_marketing).toBe(true);
  });

  it('rejects a missing required consent_checkbox', () => {
    expect(() => validateLeadFields({ fields: [], consents: [requiredConsent], permission: null }, {})).toThrow(WebsiteError);
  });

  it('allows a missing optional consent_checkbox', () => {
    const optional = { category: 'analytics', required: false };
    const result = validateLeadFields({ fields: [], consents: [optional], permission: null }, {});
    expect(result.values).toEqual({});
  });

  it('never produces a value for engage.consents/channel consent — only website-category keys exist at all', () => {
    const result = validateLeadFields({ fields: [], consents: [requiredConsent], permission: null }, { 'consent_website_marketing': true });
    expect(Object.keys(result.values)).toEqual(['consent_website_marketing']);
    expect(result.values).not.toHaveProperty('sms');
    expect(result.values).not.toHaveProperty('email_consent');
  });

  it('the email permission box: the words count when it is ticked, and only a form that has one accepts an answer to it', () => {
    const spec = { fields: [emailField], consents: [], permission: 'Kampanya e-postaları almak istiyorum' };
    expect(validateLeadFields(spec, { email: 'a@example.com', permission_email: true }).permission).toBe('Kampanya e-postaları almak istiyorum');
    expect(validateLeadFields(spec, { email: 'a@example.com', permission_email: false }).permission).toBe(false);
    expect(validateLeadFields(spec, { email: 'a@example.com' }).permission).toBe(false);
    expect(() => validateLeadFields(spec, { email: 'a@example.com', permission_email: 'yes' })).toThrow(WebsiteError);
    const none = { ...spec, permission: null };
    expect(validateLeadFields(none, { email: 'a@example.com' }).permission).toBeNull();
    expect(() => validateLeadFields(none, { email: 'a@example.com', permission_email: true })).toThrow(WebsiteError);
  });
});
