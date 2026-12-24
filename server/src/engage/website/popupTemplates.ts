import type { PopupTrigger } from './popupCampaigns.js';
import type { PopupDesignDocument, PopupFormat } from './popupSchema.js';
import { POPUP_SCHEMA_VERSION, validatePopupDesign } from './popupSchema.js';
import {
  button, checkboxField, closeAction, enablePushAction, closeButton, consentCheckbox, couponCode,
  countdown, defaultCountdownEndsAt, emailField, form, heading, idGen, nextStepAction, openUrlAction,
  phoneField, rootContainer, step, submitFormAction, text,
} from './popupTemplateBuilders.js';

/**
 * Phase 8E — professional template library (phase8-popups-plan.md §6/§8's "8E: templates + asset
 * integration", backlog.md's 8E row). Every template is a real `PopupDesignDocument` built from the
 * canonical component schema (popupSchema.ts) via the pure builders in popupTemplateBuilders.ts — not a
 * screenshot, not raw HTML, not a separate "template format": the exact same shape a hand-built campaign's
 * draft has, so picking a template and then opening it in the Craft.js editor (8D) or rendering it through
 * the production SDK (8C) needs no special case anywhere.
 *
 * Asset integration (real image upload/hosting for an `image` node) is explicitly NOT part of this file —
 * no asset pipeline exists for pop-ups yet (see the Phase 8 Campaign Intelligence session report). Every
 * template here is therefore text/CTA/coupon/countdown-only, which is also how most of these campaign
 * types actually look in the reference products. Adding image-backed variants is a clean follow-up once an
 * asset upload endpoint exists; it does not block using these templates today.
 *
 * `countdown`'s `endsAt` is computed fresh every time `listPopupTemplates()` runs (never a module-level
 * constant) so a template never hands out a deadline already in the past — see `defaultCountdownEndsAt`.
 * An admin is expected to adjust it before publishing, same as every other template field.
 */

export const POPUP_TEMPLATE_CATEGORIES = ['acquisition', 'conversion', 'engagement', 'retention'] as const;
export type PopupTemplateCategory = (typeof POPUP_TEMPLATE_CATEGORIES)[number];

export interface PopupTemplate {
  id: string;
  category: PopupTemplateCategory;
  name: string;
  description: string;
  format: PopupFormat;
  document: PopupDesignDocument;
  /** When it opens, for a template that is about a moment. Page load otherwise. */
  trigger?: PopupTrigger;
}

function finish(id: string, category: PopupTemplateCategory, name: string, description: string, format: PopupFormat, root: Parameters<typeof rootContainer>[0]): PopupTemplate {
  const document = { schemaVersion: POPUP_SCHEMA_VERSION, root: rootContainer(root) } as unknown as PopupDesignDocument;
  const result = validatePopupDesign(document);
  if (!result.ok) {
    throw new Error(`popup template "${id}" failed schema validation: ${result.errors.map((e) => `${e.path}: ${e.message}`).join('; ')}`);
  }
  return { id, category, name, description, format, document: result.document };
}

// ---------------------------------------------------------------------------------------------------------
// Customer acquisition
// ---------------------------------------------------------------------------------------------------------

function newsletterSignup(): PopupTemplate {
  const id = idGen();
  return finish('newsletter-signup', 'acquisition', 'Newsletter sign-up', 'A simple email capture modal for building a mailing list.', 'centered_modal', [
    closeButton(id()),
    heading(id(), 'Join our newsletter', 2, { align: 'center' }),
    text(id(), 'Get new arrivals, offers and stories in your inbox.', { align: 'center' }),
    form(id(), [
      emailField(id(), 'email', 'Email address', { placeholder: 'you@example.com', required: true }),
      consentCheckbox(id(), 'website_marketing', 'I want to receive marketing emails', true),
      button(id(), 'Subscribe', submitFormAction),
    ], submitFormAction, 'Thanks — you are on the list.'),
  ]);
}

function firstOrderDiscount(): PopupTemplate {
  const id = idGen();
  return finish('first-order-discount', 'acquisition', 'First-order discount', 'Offers a coupon code in exchange for an email address.', 'centered_modal', [
    closeButton(id()),
    heading(id(), '10% off your first order', 2, { align: 'center' }),
    text(id(), 'Join our list and we will send your code right away.', { align: 'center' }),
    couponCode(id(), 'WELCOME10', 'Reveal my code'),
    form(id(), [
      emailField(id(), 'email', 'Email address', { required: true }),
      consentCheckbox(id(), 'website_marketing', 'I want to receive marketing emails', true),
      button(id(), 'Get my code', submitFormAction),
    ], submitFormAction, 'Check your inbox for your code.'),
  ]);
}

function welcomeOffer(): PopupTemplate {
  const id = idGen();
  return finish('welcome-offer', 'acquisition', 'Welcome offer', 'A friendly welcome message for first-time visitors with a shop-now CTA.', 'slide_in', [
    closeButton(id()),
    heading(id(), 'Welcome!', 3),
    text(id(), "Glad you're here — take a look at what's new this week."),
    button(id(), 'Shop now', openUrlAction('https://example.com/new')),
  ]);
}

function emailLeadCapture(): PopupTemplate {
  const id = idGen();
  return finish('email-lead-capture', 'acquisition', 'Email lead capture', 'A standalone embedded email-capture form, e.g. for a landing-page section.', 'embedded_form', [
    heading(id(), 'Stay in the loop', 3),
    text(id(), 'Leave your email and we will reach out with updates.'),
    form(id(), [
      emailField(id(), 'email', 'Email address', { required: true }),
      consentCheckbox(id(), 'website_marketing', 'I want to receive marketing emails', true),
      button(id(), 'Submit', submitFormAction),
    ], submitFormAction, 'Thank you.'),
  ]);
}

function phoneLeadCapture(): PopupTemplate {
  const id = idGen();
  return finish('phone-lead-capture', 'acquisition', 'Phone lead capture', 'Captures a phone number, e.g. for a call-back or SMS-updates offer.', 'embedded_form', [
    heading(id(), 'Want a call back?', 3),
    text(id(), 'Leave your number and a member of our team will reach out.'),
    form(id(), [
      phoneField(id(), 'phone', 'Phone number', { required: true }),
      consentCheckbox(id(), 'website_marketing', 'I want to receive marketing messages', true),
      button(id(), 'Submit', submitFormAction),
    ], submitFormAction, 'Thank you — we will be in touch.'),
  ]);
}

// ---------------------------------------------------------------------------------------------------------
// Conversion optimization
// ---------------------------------------------------------------------------------------------------------

function abandonedCart(): PopupTemplate {
  const id = idGen();
  return finish('abandoned-cart', 'conversion', 'Abandoned cart', 'Reminds a visitor about items left in their cart, with a return-to-cart CTA.', 'centered_modal', [
    closeButton(id()),
    heading(id(), 'Still thinking it over?', 2, { align: 'center' }),
    text(id(), 'Your cart is saved and ready whenever you are.', { align: 'center' }),
    button(id(), 'Return to cart', openUrlAction('https://example.com/cart')),
  ]);
}

function exitIntentOffer(): PopupTemplate {
  const id = idGen();
  return { trigger: { type: 'exit_intent' }, ...finish('exit-intent-offer', 'conversion', 'Exit-intent offer', 'A last-chance discount shown as a visitor is about to leave.', 'fullscreen_overlay', [
    closeButton(id()),
    heading(id(), 'Wait — before you go', 2, { align: 'center' }),
    text(id(), "Here's 10% off if you complete your order today.", { align: 'center' }),
    form(id(), [
      emailField(id(), 'email', 'Email address', { required: true }),
      consentCheckbox(id(), 'website_marketing', 'I want to receive marketing emails', true),
      button(id(), 'Send me the code', submitFormAction),
    ], submitFormAction, 'Check your inbox for your code.'),
  ]) };
}

function freeShippingReminder(): PopupTemplate {
  const id = idGen();
  return finish('free-shipping-reminder', 'conversion', 'Free shipping reminder', 'A slim top bar reminding visitors of a free-shipping threshold.', 'top_announcement_bar', [
    closeButton(id()),
    text(id(), 'Free shipping on orders over 500 TL', { align: 'center' }),
    button(id(), 'Shop now', openUrlAction('https://example.com/shop'), 'link'),
  ]);
}

function limitedTimePromo(): PopupTemplate {
  const id = idGen();
  return finish('limited-time-promo', 'conversion', 'Limited-time promo', 'A countdown-backed discount intended to create urgency.', 'centered_modal', [
    closeButton(id()),
    heading(id(), 'Flash sale — today only', 2, { align: 'center' }),
    countdown(id(), defaultCountdownEndsAt(1), 'hide'),
    text(id(), 'Use code at checkout.', { align: 'center' }),
    button(id(), 'Shop the sale', openUrlAction('https://example.com/sale')),
  ]);
}

function productRecommendation(): PopupTemplate {
  const id = idGen();
  return finish('product-recommendation', 'conversion', 'Product recommendation', 'A light-touch slide-in suggesting a related product.', 'slide_in', [
    closeButton(id()),
    heading(id(), 'You might also like this', 3),
    text(id(), 'Popular with customers who viewed this page.'),
    button(id(), 'Take a look', openUrlAction('https://example.com/recommended')),
  ]);
}

// ---------------------------------------------------------------------------------------------------------
// Customer engagement
// ---------------------------------------------------------------------------------------------------------

function announcement(): PopupTemplate {
  const id = idGen();
  return finish('announcement', 'engagement', 'Site announcement', 'A simple top bar for store-wide news (holiday hours, a sale, a notice).', 'top_announcement_bar', [
    closeButton(id()),
    text(id(), 'We now ship nationwide — free returns on every order.', { align: 'center' }),
  ]);
}

function newCollection(): PopupTemplate {
  const id = idGen();
  return finish('new-collection', 'engagement', 'New collection', 'Introduces a newly published collection or category.', 'centered_modal', [
    closeButton(id()),
    heading(id(), 'The new collection is here', 2, { align: 'center' }),
    text(id(), 'Take an early look before everyone else does.', { align: 'center' }),
    button(id(), 'Explore the collection', openUrlAction('https://example.com/collections/new')),
  ]);
}

function productLaunch(): PopupTemplate {
  const id = idGen();
  return finish('product-launch', 'engagement', 'Product launch', 'Builds anticipation for an upcoming product with a countdown.', 'centered_modal', [
    closeButton(id()),
    heading(id(), "Something new is coming", 2, { align: 'center' }),
    countdown(id(), defaultCountdownEndsAt(5), 'show_message', "It's here — take a look."),
    button(id(), 'Notify me', openUrlAction('https://example.com/launch')),
  ]);
}

function countdownTemplate(): PopupTemplate {
  const id = idGen();
  return finish('countdown', 'engagement', 'Countdown', 'A general-purpose countdown for an event, restock or deadline, with no coupon.', 'bottom_announcement_bar', [
    closeButton(id()),
    text(id(), 'Back in stock in:', { align: 'center' }),
    countdown(id(), defaultCountdownEndsAt(3), 'hide'),
  ]);
}

function seasonalPromo(): PopupTemplate {
  const id = idGen();
  return finish('seasonal-promo', 'engagement', 'Seasonal promo', 'A themed modal for a seasonal or holiday campaign.', 'centered_modal', [
    closeButton(id()),
    heading(id(), 'Our seasonal picks are here', 2, { align: 'center' }),
    text(id(), 'A curated selection, for a limited time.', { align: 'center' }),
    button(id(), 'See the picks', openUrlAction('https://example.com/seasonal')),
  ]);
}

// ---------------------------------------------------------------------------------------------------------
// Retention
// ---------------------------------------------------------------------------------------------------------

function returningCustomerOffer(): PopupTemplate {
  const id = idGen();
  return finish('returning-customer-offer', 'retention', 'Returning-customer offer', "A welcome-back discount for a visitor who's been here before.", 'centered_modal', [
    closeButton(id()),
    heading(id(), 'Welcome back', 2, { align: 'center' }),
    text(id(), "Here's something for coming back.", { align: 'center' }),
    button(id(), 'Shop now', openUrlAction('https://example.com/shop')),
  ]);
}

function pushOptIn(): PopupTemplate {
  const id = idGen();
  return finish('push-optin', 'retention', 'Push opt-in prompt', 'Offers browser notifications. Shows to visitors who accepted website marketing and do not get notifications yet; the button asks the browser for permission.', 'floating_notification', [
    closeButton(id()),
    heading(id(), 'Never miss a deal', 4),
    text(id(), 'Turn on notifications for order updates and offers.'),
    button(id(), 'Turn on notifications', enablePushAction),
    button(id(), 'Maybe later', closeAction, 'link'),
  ]);
}

function feedback(): PopupTemplate {
  const id = idGen();
  return finish('feedback', 'retention', 'Feedback prompt', 'A lightweight slide-in asking for quick feedback.', 'slide_in', [
    closeButton(id()),
    heading(id(), 'How are we doing?', 4),
    text(id(), "We'd love thirty seconds of your feedback."),
    button(id(), 'Share feedback', openUrlAction('https://example.com/feedback')),
  ]);
}

function survey(): PopupTemplate {
  const id = idGen();
  return finish('survey', 'retention', 'Short survey', 'A single-question embedded survey form.', 'embedded_form', [
    heading(id(), 'One quick question', 3),
    text(id(), 'What brought you to our site today?'),
    form(id(), [
      checkboxField(id(), 'answer_browsing', 'Just browsing'),
      checkboxField(id(), 'answer_specific_product', 'Looking for something specific'),
      checkboxField(id(), 'answer_returning', "I've bought here before"),
      button(id(), 'Submit', submitFormAction),
    ], submitFormAction, 'Thanks for the feedback.'),
  ]);
}

function multiStepPromo(): PopupTemplate {
  const id = idGen();
  return finish('multi-step-promo', 'retention', 'Multi-step promo', 'A two-step campaign: an intro screen, then an email-capture step.', 'multi_step', [
    step(id(), 'Welcome', [
      closeButton(id()),
      heading(id(), 'Unlock a reward', 2, { align: 'center' }),
      text(id(), "Answer isn't required — just tell us your email.", { align: 'center' }),
      button(id(), 'Continue', nextStepAction),
    ]),
    step(id(), 'Email', [
      closeButton(id()),
      emailField(id(), 'email', 'Email address', { required: true }),
      consentCheckbox(id(), 'website_marketing', 'I want to receive marketing emails', true),
      button(id(), 'Claim my reward', submitFormAction),
    ]),
  ]);
}

const BUILDERS: Array<() => PopupTemplate> = [
  newsletterSignup, firstOrderDiscount, welcomeOffer, emailLeadCapture, phoneLeadCapture,
  abandonedCart, exitIntentOffer, freeShippingReminder, limitedTimePromo, productRecommendation,
  announcement, newCollection, productLaunch, countdownTemplate, seasonalPromo,
  returningCustomerOffer, pushOptIn, feedback, survey, multiStepPromo,
];

/** Rebuilt on every call (not module-level) so countdown defaults are never stale — see the builders'
 * `defaultCountdownEndsAt`. Cheap: ~20 small, pure object constructions plus their own schema validation. */
export function listPopupTemplates(): PopupTemplate[] {
  return BUILDERS.map((build) => build());
}
