import type { CopyLanguage } from '../copy/copyDraft.js';
import { withEngageTenant } from '../db.js';
import { asBrandLook, type BrandLook } from './brandLook.js';
import { WebsiteError } from './errors.js';
import type { PopupFrequencyCaps, PopupTrigger } from './popupCampaigns.js';
import { designPopup, type DesignContent, type DesignParts } from './popupDesign.js';
import { DEFAULT_LOOK, type PopupPalette } from './popupDress.js';
import { validatePopupDesign, type PopupDesignDocument, type PopupFormat } from './popupSchema.js';
import { closeAction, enablePushAction, openUrlAction } from './popupTemplateBuilders.js';
import type { AudienceRule } from './pushAudience.js';

/**
 * The ready-made pop-ups (Phase 8E, redrawn in PX-05, ADR-043). A template is words in two languages plus the moment, the
 * audience and the limits that fit its goal; `designPopup` draws it, as it does for "Write with AI". With an installation
 * they come in that shop's saved look and their buttons open its own website, so a card in the gallery is exactly the
 * campaign that "Use this template" makes.
 *
 * Offers, codes and amounts are examples. `check` tells the marketer which ones to replace. Dates are worked out on every
 * call, so nobody gets a countdown that is over.
 */

export const POPUP_TEMPLATE_CATEGORIES = ['acquisition', 'conversion', 'engagement', 'retention', 'occasions'] as const;
export type PopupTemplateCategory = (typeof POPUP_TEMPLATE_CATEGORIES)[number];

export interface PopupTemplate {
  id: string;
  category: PopupTemplateCategory;
  name: string;
  description: string;
  language: CopyLanguage;
  format: PopupFormat;
  document: PopupDesignDocument;
  trigger: PopupTrigger;
  audienceRule: AudienceRule;
  frequencyCaps: PopupFrequencyCaps;
  /** What is only an example and has to be replaced. */
  check?: string;
  /** The day it is for, as text, for a shopping day. */
  when?: string;
}

interface Words {
  eyebrow?: string; highlight?: string; heading: string; text?: string; button?: string; note?: string; success?: string; coupon?: string;
  ended?: string; second?: string; choices?: Array<{ name: string; label: string }>; formStep?: { heading: string; next: string };
}
interface Definition {
  id: string; category: PopupTemplateCategory; name: string; description: string;
  format: DesignContent['format']; layout: DesignContent['layout']; look: PopupPalette;
  fields?: DesignContent['fields'];
  /** What the button does; the shop's website otherwise. */
  action?: typeof enablePushAction;
  trigger: PopupTrigger; audience?: AudienceRule; caps: PopupFrequencyCaps;
  check?: string;
  endsAt?: (now: Date) => string;
  /** The last day it is of use, and that day in words. */
  day?: (now: Date) => { last: number; words: string };
  tr: Words; en: Words;
}

// ---- Looks of their own, for a shop that has not saved one -----------------------------------------------------------

const palette = (background: string, text: string, accent: string, accentEnd: string | null, button: string, buttonText: string, corners: PopupPalette['corners'], font: PopupPalette['font']): PopupPalette => (
  { background, text, accent, accent_end: accentEnd, button, button_text: buttonText, corners, font });
const INDIGO = DEFAULT_LOOK;
const FOREST = palette('#fbfaf5', '#1d2b22', '#14532d', '#166534', '#14532d', '#ffffff', 'soft', 'elegant');
const CORAL = palette('#fff7f3', '#3b1f1a', '#b93a1e', '#a21c44', '#b93a1e', '#ffffff', 'round', 'friendly');
const NIGHT = palette('#0f172a', '#f8fafc', '#facc15', null, '#facc15', '#0f172a', 'soft', 'condensed');
const OCEAN = palette('#f5fafc', '#0f2a3a', '#0c4a6e', '#0e7490', '#0c4a6e', '#ffffff', 'soft', 'modern');
const SAND = palette('#faf5ec', '#33271a', '#6b3f1d', null, '#33271a', '#ffffff', 'square', 'elegant');
const ROSE = palette('#fff5f7', '#4a1426', '#9f1239', '#be185d', '#9f1239', '#ffffff', 'round', 'elegant');
const RED = palette('#fffaf7', '#2b1212', '#991b1b', '#b91c1c', '#991b1b', '#ffffff', 'soft', 'elegant');
const SUN = palette('#fffbeb', '#292524', '#f59e0b', null, '#292524', '#ffffff', 'round', 'friendly');

// ---- When, who and how often -------------------------------------------------------------------------------------------

const DAY = 86_400_000;
const after = (seconds: number): PopupTrigger => ({ type: 'delay', afterSeconds: seconds });
const NEW: AudienceRule = { new_visitors: { sinceDays: 30 } };
const BACK: AudienceRule = { returning_visitors: true };
/** Opens over the page: once per visit, not every day, and it stops after a few times. */
const calm = (days: number, times: number): PopupFrequencyCaps => (
  { maxImpressionsPerSession: 1, maxImpressionsPerVisitor: times, cooldownMinutes: days * 1440, suppressAfterConversion: true });
/** Stays on the page while the visitor reads, so a limit per visit would make it vanish on the next page. */
const STAYS: PopupFrequencyCaps = { suppressAfterConversion: true, suppressAfterDismiss: true };
/** Part of the page, so there is nothing to close. */
const IN_PAGE: PopupFrequencyCaps = { suppressAfterConversion: true };

// ---- Days. Everything in Türkiye time (UTC+3 all year) --------------------------------------------------------------------

const HOURS_AHEAD = 3 * 3_600_000;
const atMidnight = (year: number, month: number, day: number): number => Date.UTC(year, month - 1, day) - HOURS_AHEAD;
const yearOf = (now: Date): number => new Date(now.getTime() + HOURS_AHEAD).getUTCFullYear();
/** The end of the day `days` from now. */
const endOfDay = (now: Date, days: number): string => {
  const local = new Date(now.getTime() + HOURS_AHEAD + days * DAY);
  return new Date(atMidnight(local.getUTCFullYear(), local.getUTCMonth() + 1, local.getUTCDate() + 1) - 60_000).toISOString();
};
const inWords = (at: number, day = true): string => new Date(at).toLocaleDateString('en-GB', { timeZone: 'Europe/Istanbul', ...(day ? { day: 'numeric' } : {}), month: 'long', year: 'numeric' });

/** The next time this day comes, today included. */
function next(dayIn: (year: number) => number, wholeMonth = false) {
  return (now: Date): { last: number; words: string } => {
    const lasts = (year: number): number => {
      const at = new Date(dayIn(year) + HOURS_AHEAD);
      return wholeMonth ? atMidnight(year, at.getUTCMonth() + 2, 1) : dayIn(year) + DAY;
    };
    const year = lasts(yearOf(now)) > now.getTime() ? yearOf(now) : yearOf(now) + 1;
    return { last: lasts(year), words: inWords(dayIn(year), !wholeMonth) };
  };
}
const fixedDay = (month: number, day: number) => next((year) => atMidnight(year, month, day));
const month = (value: number) => next((year) => atMidnight(year, value, 1), true);
/** For example the second Sunday of May. */
const sundayOf = (value: number, which: number) => next((year) => (
  atMidnight(year, value, 1 + ((7 - new Date(Date.UTC(year, value - 1, 1)).getUTCDay()) % 7) + (which - 1) * 7)));

const OFFER = 'The discount and the code are examples. Use a code that works in your shop.';
const DISCOUNT = 'The discount is an example.';
const PAGE = 'The button opens your home page. Choose the right page in the editor.';

const DEFINITIONS: Definition[] = [
  // ---- Customer acquisition ----
  {
    id: 'newsletter-signup', category: 'acquisition', name: 'Newsletter sign-up', description: 'Asks readers for their email address, once they have looked around.',
    format: 'centered_modal', layout: 'side_panel', look: FOREST, fields: ['email'], trigger: { type: 'scroll_percentage', percent: 50 }, caps: calm(7, 3),
    tr: { eyebrow: 'Bülten', heading: 'Yeniliklerden ilk siz haberdar olun', text: 'Yeni ürünler ve kampanyalar e-posta kutunuza gelsin.', button: 'Abone ol', success: 'Teşekkürler, listemize eklendiniz.' },
    en: { eyebrow: 'Newsletter', heading: 'Be the first to hear what is new', text: 'New arrivals and offers, straight to your inbox.', button: 'Subscribe', success: 'Thank you, you are on the list.' },
  },
  {
    id: 'first-order-discount', category: 'acquisition', name: 'First-order discount', description: 'A discount code for new visitors, in exchange for their email address.',
    format: 'centered_modal', layout: 'side_panel', look: CORAL, fields: ['email'], trigger: after(8), audience: NEW, caps: calm(3, 3), check: OFFER,
    tr: { highlight: '%10', eyebrow: 'Yeni üyelere', heading: 'İlk siparişinize özel indirim', text: 'E-posta adresinizi bırakın, kodunuzu hemen görün.', button: 'Kodumu göster', success: 'Aramıza hoş geldiniz!', coupon: 'HOSGELDIN10' },
    en: { highlight: '10%', eyebrow: 'New here?', heading: 'Off your very first order', text: 'Leave your email address and see your code right away.', button: 'Show my code', success: 'Welcome!', coupon: 'WELCOME10' },
  },
  {
    id: 'welcome-offer', category: 'acquisition', name: 'Welcome', description: 'A friendly hello in the corner that leads new visitors to what is new.',
    format: 'slide_in', layout: 'top_band', look: OCEAN, trigger: after(5), audience: NEW, caps: calm(7, 2), check: PAGE,
    tr: { eyebrow: 'Hoş geldiniz', heading: 'Buradan başlayın', text: 'Yeni gelenleri sizin için bir araya getirdik.', button: 'Yenilere göz at' },
    en: { eyebrow: 'Welcome', heading: 'A good place to start', text: 'We put our new arrivals together for you.', button: 'See what is new' },
  },
  {
    id: 'email-lead-capture', category: 'acquisition', name: 'Email form in the page', description: 'A sign-up form that is part of a page, for example below an article.',
    format: 'embedded_form', layout: 'centered', look: SAND, fields: ['email'], trigger: { type: 'page_load' }, caps: IN_PAGE,
    tr: { heading: 'Haberdar olmak ister misiniz?', text: 'E-posta adresinizi bırakın, yenilikleri size yazalım.', button: 'Beni haberdar et', success: 'Teşekkürler, kaydınızı aldık.' },
    en: { heading: 'Would you like to stay in touch?', text: 'Leave your email address and we will write when there is news.', button: 'Keep me posted', success: 'Thank you, we have saved your address.' },
  },
  {
    id: 'phone-lead-capture', category: 'acquisition', name: 'Call me back', description: 'Asks for a phone number so that your team can call. Part of a page.',
    format: 'embedded_form', layout: 'top_band', look: OCEAN, fields: ['first_name', 'phone'], trigger: { type: 'page_load' }, caps: IN_PAGE,
    tr: { heading: 'Sizi arayalım', text: 'Numaranızı bırakın, ekibimiz size dönsün.', button: 'Beni arayın', success: 'Teşekkürler, sizi arayacağız.' },
    en: { heading: 'Let us call you', text: 'Leave your number and our team will get back to you.', button: 'Call me', success: 'Thank you, we will call you.' },
  },
  // ---- Conversion ----
  {
    id: 'abandoned-cart', category: 'conversion', name: 'Abandoned cart', description: 'Reminds visitors of a cart they left waiting.',
    format: 'centered_modal', layout: 'side_panel', look: INDIGO, trigger: { type: 'cart_abandonment', inactivityMinutes: 5 }, caps: calm(1, 3), check: 'The button opens your home page. Choose your cart page in the editor.',
    tr: { eyebrow: 'Sepetiniz', heading: 'Ürünleriniz sizi bekliyor', text: 'Kaldığınız yerden devam edebilirsiniz.', button: 'Sepetime dön' },
    en: { eyebrow: 'Your cart', heading: 'Your items are waiting', text: 'You can carry on where you left off.', button: 'Back to my cart' },
  },
  {
    id: 'exit-intent-offer', category: 'conversion', name: 'Before you go', description: 'A last offer on the whole screen when a visitor is about to leave.',
    format: 'fullscreen_overlay', layout: 'solid', look: ROSE, fields: ['email'], trigger: { type: 'exit_intent' }, caps: calm(7, 2), check: OFFER,
    tr: { eyebrow: 'Gitmeden önce', highlight: '%10', heading: 'Bu indirim sizin için', text: 'E-posta adresinizi bırakın, kodunuzu hemen görün.', button: 'Kodumu göster', success: 'Teşekkürler!', coupon: 'GITME10' },
    en: { eyebrow: 'Before you go', highlight: '10%', heading: 'This discount is for you', text: 'Leave your email address and see your code right away.', button: 'Show my code', success: 'Thank you!', coupon: 'STAY10' },
  },
  {
    id: 'free-shipping-reminder', category: 'conversion', name: 'Free shipping', description: 'A thin bar at the top that says from which amount shipping is free.',
    format: 'top_announcement_bar', layout: 'solid', look: FOREST, trigger: { type: 'page_load' }, caps: STAYS, check: 'The amount is an example.',
    tr: { heading: '500 TL ve üzeri siparişlerde kargo ücretsiz', button: 'Alışverişe başla' },
    en: { heading: 'Free shipping on orders over 500 TL', button: 'Start shopping' },
  },
  {
    id: 'limited-time-promo', category: 'conversion', name: 'Limited-time offer', description: 'A discount with a running countdown to its last minute.',
    format: 'centered_modal', layout: 'top_band', look: NIGHT, trigger: after(3), caps: calm(1, 3), check: `${OFFER} So is the end of the countdown.`, endsAt: (now) => endOfDay(now, 2),
    tr: { highlight: '%20', heading: 'Kısa süreli indirim', text: 'Kodu sepetinizde kullanın.', button: 'Fırsatı yakala', coupon: 'FIRSAT20', ended: 'Bu kampanya sona erdi.' },
    en: { highlight: '20%', heading: 'Off for a short time', text: 'Use the code in your cart.', button: 'Shop the offer', coupon: 'SAVE20', ended: 'This offer has ended.' },
  },
  {
    id: 'product-recommendation', category: 'conversion', name: 'Help choosing', description: 'Offers your own selection to visitors who looked at a few pages.',
    format: 'slide_in', layout: 'top_band', look: SAND, trigger: { type: 'page_count', minPages: 4 }, caps: calm(3, 3), check: PAGE,
    tr: { eyebrow: 'Kararsız mı kaldınız?', heading: 'Sizin için seçtiklerimiz', text: 'Ekibimizin seçtiği ürünlere bir göz atın.', button: 'Seçkiyi gör' },
    en: { eyebrow: 'Not sure yet?', heading: 'Our picks for you', text: 'Take a look at what our team has chosen.', button: 'See the selection' },
  },
  // ---- Engagement ----
  {
    id: 'announcement', category: 'engagement', name: 'Announcement', description: 'A thin bar at the top for news about the shop.',
    format: 'top_announcement_bar', layout: 'solid', look: INDIGO, trigger: { type: 'page_load' }, caps: STAYS, check: 'The news is an example. Write your own.',
    tr: { heading: 'Müşteri hizmetlerimiz hafta içi 09.00-18.00 arasında yanınızda' },
    en: { heading: 'Our customer service is here for you on weekdays from 9:00 to 18:00' },
  },
  {
    id: 'new-collection', category: 'engagement', name: 'New collection', description: 'Introduces a new collection or category.',
    format: 'centered_modal', layout: 'solid', look: SAND, trigger: after(5), caps: calm(7, 2), check: PAGE,
    tr: { eyebrow: 'Yeni koleksiyon', heading: 'Yeni koleksiyonumuz sizlerle', text: 'Her parçasına ilk siz göz atın.', button: 'Koleksiyonu keşfet' },
    en: { eyebrow: 'New collection', heading: 'Our new collection is here', text: 'Be among the first to see every piece.', button: 'Explore the collection' },
  },
  {
    id: 'product-launch', category: 'engagement', name: 'Coming soon', description: 'Counts down to a launch and collects addresses of those who want to know.',
    format: 'centered_modal', layout: 'side_panel', look: NIGHT, fields: ['email'], trigger: after(5), caps: calm(3, 3), check: 'The day of the launch is an example.', endsAt: (now) => endOfDay(now, 7),
    tr: { eyebrow: 'Çok yakında', heading: 'Yeni bir şey geliyor', text: 'Satışa çıktığında size yazalım.', button: 'Bana haber ver', success: 'Teşekkürler, size haber vereceğiz.', ended: 'Artık satışta!' },
    en: { eyebrow: 'Coming soon', heading: 'Something new is on its way', text: 'We will write to you when it goes on sale.', button: 'Let me know', success: 'Thank you, we will let you know.', ended: 'It is here!' },
  },
  {
    id: 'countdown', category: 'engagement', name: 'Countdown', description: 'A thin bar at the bottom that counts down to an event or the return of a product.',
    format: 'bottom_announcement_bar', layout: 'solid', look: CORAL, trigger: { type: 'page_load' }, caps: STAYS, check: 'The end of the countdown is an example.', endsAt: (now) => endOfDay(now, 3),
    tr: { heading: 'Yeniden stokta olmasına kalan süre:' },
    en: { heading: 'Back in stock in:' },
  },
  {
    id: 'seasonal-promo', category: 'engagement', name: 'New season', description: 'Shows your selection for the season.',
    format: 'centered_modal', layout: 'top_band', look: SUN, trigger: after(5), caps: calm(7, 2), check: PAGE,
    tr: { eyebrow: 'Yeni sezon', heading: 'Mevsimin seçkisi hazır', text: 'Bu mevsim için seçtiklerimizi bir araya getirdik.', button: 'Seçkiyi gör' },
    en: { eyebrow: 'New season', heading: 'Our picks for the season', text: 'Everything we chose for this time of year, in one place.', button: 'See the picks' },
  },
  // ---- Retention ----
  {
    id: 'returning-customer-offer', category: 'retention', name: 'Welcome back', description: 'A discount for visitors who have been here before.',
    format: 'centered_modal', layout: 'solid', look: OCEAN, trigger: after(5), audience: BACK, caps: calm(14, 2), check: OFFER,
    tr: { eyebrow: 'Tekrar hoş geldiniz', highlight: '%15', heading: 'Sizi yeniden görmek güzel', text: 'Bu kod bir sonraki siparişiniz için.', button: 'Alışverişe başla', coupon: 'TEKRAR15' },
    en: { eyebrow: 'Welcome back', highlight: '15%', heading: 'Good to see you again', text: 'This code is for your next order.', button: 'Start shopping', coupon: 'AGAIN15' },
  },
  {
    id: 'push-optin', category: 'retention', name: 'Push opt-in prompt', description: 'Offers browser notifications. Only visitors who accepted marketing on your website and do not get notifications yet see it.',
    format: 'floating_notification', layout: 'centered', look: INDIGO, action: enablePushAction, trigger: after(10), caps: calm(7, 3),
    tr: { heading: 'Fırsatları kaçırmayın', text: 'Yeni ürünleri ve kampanyaları bildirimle öğrenin.', button: 'Bildirimleri aç', second: 'Belki sonra' },
    en: { heading: 'Never miss an offer', text: 'Hear about new products and offers with a notification.', button: 'Turn on notifications', second: 'Maybe later' },
  },
  {
    id: 'feedback', category: 'retention', name: 'Feedback', description: 'Asks in the corner what went well. The answers are saved with the campaign.',
    format: 'slide_in', layout: 'top_band', look: FOREST, trigger: { type: 'page_count', minPages: 5 }, caps: calm(30, 2),
    tr: {
      eyebrow: 'Görüşünüz', heading: 'Sizce nasıl gidiyoruz?', text: 'Size uyanları işaretleyin.', button: 'Gönder', success: 'Teşekkürler, görüşünüzü aldık.',
      choices: [{ name: 'easy_to_find', label: 'Aradığımı kolayca buldum' }, { name: 'clear_information', label: 'Ürün bilgileri yeterliydi' }, { name: 'would_return', label: 'Tekrar gelirim' }],
    },
    en: {
      eyebrow: 'Your opinion', heading: 'How are we doing?', text: 'Tick what is true for you.', button: 'Send', success: 'Thank you for your feedback.',
      choices: [{ name: 'easy_to_find', label: 'I found things easily' }, { name: 'clear_information', label: 'The product details were clear' }, { name: 'would_return', label: 'I would come back' }],
    },
  },
  {
    id: 'survey', category: 'retention', name: 'Short survey', description: 'One question with answers to tick, as part of a page.',
    format: 'embedded_form', layout: 'top_band', look: SUN, trigger: { type: 'page_load' }, caps: IN_PAGE,
    tr: {
      eyebrow: 'Tek soru', heading: 'Bugün sizi buraya ne getirdi?', button: 'Gönder', success: 'Teşekkürler.',
      choices: [{ name: 'answer_browsing', label: 'Sadece bakıyorum' }, { name: 'answer_specific_product', label: 'Belirli bir ürün arıyorum' }, { name: 'answer_gift', label: 'Hediye arıyorum' }, { name: 'answer_returning', label: 'Daha önce de alışveriş yaptım' }],
    },
    en: {
      eyebrow: 'One question', heading: 'What brought you here today?', button: 'Send', success: 'Thank you.',
      choices: [{ name: 'answer_browsing', label: 'Just browsing' }, { name: 'answer_specific_product', label: 'Looking for a certain product' }, { name: 'answer_gift', label: 'Looking for a gift' }, { name: 'answer_returning', label: 'I have bought here before' }],
    },
  },
  {
    id: 'multi-step-promo', category: 'retention', name: 'Two steps to a reward', description: 'Shows the offer first and asks for the email address on a second screen.',
    format: 'multi_step', layout: 'solid', look: INDIGO, fields: ['email'], trigger: after(10), caps: calm(7, 2), check: OFFER,
    tr: { eyebrow: 'Size özel', highlight: '%15', heading: 'Bir sonraki siparişinizde indirim', text: 'İki kısa adımda kodunuz hazır.', button: 'Kodumu göster', success: 'Teşekkürler!', coupon: 'OZEL15', formStep: { heading: 'Kodu kime hazırlayalım?', next: 'İndirimi istiyorum' } },
    en: { eyebrow: 'Just for you', highlight: '15%', heading: 'Off your next order', text: 'Two short steps and your code is ready.', button: 'Show my code', success: 'Thank you!', coupon: 'FORYOU15', formStep: { heading: 'Who is the code for?', next: 'I want the discount' } },
  },
  // ---- Shopping days in Türkiye. Shown with the next one first. ----
  {
    id: 'new-year', category: 'occasions', name: 'New Year', description: 'Gifts for the New Year, with a countdown to midnight.',
    format: 'centered_modal', layout: 'top_band', look: RED, trigger: after(5), caps: calm(3, 3), check: PAGE,
    day: fixedDay(12, 31), endsAt: (now) => new Date(fixedDay(12, 31)(now).last).toISOString(),
    tr: { eyebrow: 'Yılbaşı', heading: 'Yeni yıla hediyelerle girin', text: 'Sevdikleriniz için yılbaşı seçkimiz hazır. Yeni yıla kalan süre:', button: 'Hediyelere bak', ended: 'Mutlu yıllar!' },
    en: { eyebrow: 'New Year', heading: 'Start the new year with a gift', text: 'Our New Year selection is ready. Time left until midnight:', button: 'See the gifts', ended: 'Happy New Year!' },
  },
  {
    id: 'valentines-day', category: 'occasions', name: "Valentine's Day", description: 'Gift ideas for 14 February.',
    format: 'centered_modal', layout: 'side_panel', look: ROSE, trigger: after(5), caps: calm(3, 3), check: PAGE, day: fixedDay(2, 14),
    tr: { highlight: '14 Şubat', eyebrow: 'Sevgililer Günü', heading: 'Kalpten bir hediye seçin', text: 'Sevgililer Günü için seçtiklerimiz burada.', button: 'Hediyeleri gör' },
    en: { highlight: '14 Feb', eyebrow: "Valentine's Day", heading: 'Choose a gift from the heart', text: "Our picks for Valentine's Day are here.", button: 'See the gifts' },
  },
  {
    id: 'childrens-day', category: 'occasions', name: "Children's Day (23 April)", description: 'For the National Sovereignty and Children’s Day.',
    format: 'centered_modal', layout: 'side_panel', look: SUN, trigger: after(5), caps: calm(3, 3), check: PAGE, day: fixedDay(4, 23),
    tr: { highlight: '23 Nisan', eyebrow: 'Çocuk Bayramı', heading: 'Çocukların bayramı kutlu olsun', text: 'Bu güne özel seçkimizle onları sevindirin.', button: 'Seçkiyi gör' },
    en: { highlight: '23 April', eyebrow: "Children's Day", heading: "Happy Children's Day", text: 'Make them smile with our selection for the day.', button: 'See the selection' },
  },
  {
    id: 'mothers-day', category: 'occasions', name: "Mother's Day", description: 'Gift ideas for the second Sunday of May.',
    format: 'centered_modal', layout: 'solid', look: ROSE, trigger: after(5), caps: calm(3, 3), check: PAGE, day: sundayOf(5, 2),
    tr: { eyebrow: 'Anneler Günü', heading: 'Annenize güzel bir sürpriz yapın', text: 'Anneler Günü için hediye önerilerimize göz atın.', button: 'Hediyeleri gör' },
    en: { eyebrow: "Mother's Day", heading: 'Surprise your mother', text: "Take a look at our gift ideas for Mother's Day.", button: 'See the gifts' },
  },
  {
    id: 'fathers-day', category: 'occasions', name: "Father's Day", description: 'Gift ideas for the third Sunday of June.',
    format: 'centered_modal', layout: 'side_panel', look: OCEAN, trigger: after(5), caps: calm(3, 3), check: PAGE, day: sundayOf(6, 3),
    tr: { eyebrow: 'Babalar Günü', heading: 'Babanız için en güzel hediye', text: 'Babalar Günü için hediye önerilerimize göz atın.', button: 'Hediyeleri gör' },
    en: { eyebrow: "Father's Day", heading: 'The right gift for your father', text: "Take a look at our gift ideas for Father's Day.", button: 'See the gifts' },
  },
  {
    id: 'back-to-school', category: 'occasions', name: 'Back to school', description: 'Everything for the first day of school, in September.',
    format: 'slide_in', layout: 'top_band', look: SUN, trigger: after(5), caps: calm(3, 3), check: PAGE, day: month(9),
    tr: { eyebrow: 'Okula dönüş', heading: 'Yeni döneme hazır mısınız?', text: 'Okul için gerekenleri tek sayfada topladık.', button: 'Okul listesine bak' },
    en: { eyebrow: 'Back to school', heading: 'Ready for the new term?', text: 'We put everything for school on one page.', button: 'See the school list' },
  },
  {
    id: 'republic-day', category: 'occasions', name: 'Republic Day (29 October)', description: 'A greeting for Republic Day, without an offer.',
    format: 'centered_modal', layout: 'side_panel', look: RED, trigger: after(5), caps: calm(1, 1), day: fixedDay(10, 29), check: PAGE,
    tr: { highlight: '29 Ekim', eyebrow: 'Cumhuriyet Bayramı', heading: 'Cumhuriyet Bayramımız kutlu olsun', text: 'Bu büyük günü hep birlikte kutluyoruz.', button: 'Alışverişe devam et' },
    en: { highlight: '29 Oct', eyebrow: 'Republic Day', heading: 'Happy Republic Day', text: 'We are celebrating this great day together.', button: 'Continue shopping' },
  },
  {
    id: 'november-sale', category: 'occasions', name: 'November sale', description: 'For the big discount weeks in November.',
    format: 'centered_modal', layout: 'top_band', look: NIGHT, trigger: after(3), caps: calm(1, 4), day: month(11), check: DISCOUNT,
    tr: { highlight: '%30', eyebrow: 'Kasım indirimleri', heading: 'Kasım boyunca indirim', button: 'İndirimlere git', note: 'Seçili ürünlerde geçerlidir.' },
    en: { highlight: '30%', eyebrow: 'November sale', heading: 'Off all through November', button: 'Go to the sale', note: 'On selected products.' },
  },
  {
    id: 'teachers-day', category: 'occasions', name: "Teachers' Day", description: 'Gift ideas for 24 November.',
    format: 'slide_in', layout: 'top_band', look: FOREST, trigger: after(5), caps: calm(3, 3), check: PAGE, day: fixedDay(11, 24),
    tr: { highlight: '24 Kasım', eyebrow: 'Öğretmenler Günü', heading: 'Öğretmeninize teşekkür edin', text: 'Öğretmenler Günü için küçük hediyeler seçtik.', button: 'Hediyeleri gör' },
    en: { highlight: '24 Nov', eyebrow: "Teachers' Day", heading: 'Say thank you to a teacher', text: "We chose small gifts for Teachers' Day.", button: 'See the gifts' },
  },
  {
    // The two religious holidays move by about eleven days a year, so there is no date to work out here.
    id: 'bayram', category: 'occasions', name: 'Ramazan and Kurban Bayramı', description: 'A greeting for both religious holidays.',
    format: 'centered_modal', layout: 'solid', look: FOREST, trigger: after(5), caps: calm(1, 2), check: `${PAGE} The date changes every year, so start it yourself.`,
    tr: { heading: 'İyi bayramlar', text: 'Sevdiklerinizle birlikte güzel bir bayram geçirmenizi dileriz.', button: 'Bayram seçkisine bak' },
    en: { heading: 'Happy Bayram', text: 'We wish you a lovely holiday with the people you love.', button: 'See the holiday selection' },
  },
];

export interface TemplateOptions {
  language?: CopyLanguage;
  /** The shop's saved look. Without it, every template has colours of its own. */
  brand?: BrandLook | null;
  /** The website that the buttons open. */
  origin?: string;
  now?: Date;
}

function build(d: Definition, options: TemplateOptions): PopupTemplate {
  const { language = 'en', brand = null, origin = 'https://example.com', now = new Date() } = options;
  const words = d[language];
  const parts: DesignParts = {
    language, brand, action: d.action ?? openUrlAction(new URL('/', origin).href), endsAt: d.endsAt?.(now) ?? null, ended: words.ended,
    ...(words.second ? { second: { label: words.second, action: closeAction } } : {}), choices: words.choices, formStep: words.formStep,
  };
  const { format, document } = designPopup({
    format: d.format, layout: d.layout, look: brand ? null : d.look, fields: d.fields ?? [], coupon: words.coupon ?? null,
    eyebrow: words.eyebrow ?? '', highlight: words.highlight ?? '', heading: words.heading, text: words.text ?? '', button: words.button ?? '', note: words.note ?? '', success: words.success ?? '',
  }, parts);
  const checked = validatePopupDesign(document);
  if (!checked.ok) throw new Error(`popup template "${d.id}" is not a valid design: ${checked.errors.map((e) => `${e.path}: ${e.message}`).join('; ')}`);
  return {
    id: d.id, category: d.category, name: d.name, description: d.description, language, format, document: checked.document,
    trigger: d.trigger, audienceRule: d.audience ?? { all: true }, frequencyCaps: d.caps, ...(d.check ? { check: d.check } : {}), ...(d.day ? { when: d.day(now).words } : {}),
  };
}

export function listPopupTemplates(options: TemplateOptions = {}): PopupTemplate[] {
  const now = options.now ?? new Date();
  const turn = (d: Definition): number => (d.category !== 'occasions' ? 0 : d.day?.(now).last ?? Number.MAX_SAFE_INTEGER);
  return [...DEFINITIONS].sort((a, b) => turn(a) - turn(b)).map((d) => build(d, { ...options, now }));
}

/** The templates for one website: in its saved look, unless `colours=template` asks for their own. */
export async function popupTemplatesFor(orgId: string, query: { installation?: unknown; language?: unknown; colours?: unknown }): Promise<{ templates: PopupTemplate[]; hasLook: boolean }> {
  const language = query.language ?? 'en';
  if (language !== 'tr' && language !== 'en') throw new WebsiteError(400, 'language must be tr or en', 'invalid');
  if (query.installation === undefined) return { templates: listPopupTemplates({ language }), hasLook: false };
  const site = await withEngageTenant(orgId, async (c) => (await c.query<{ origin: string; brand_look: unknown }>(
    `SELECT origin, brand_look FROM engage.website_installations WHERE organization_id = $1 AND id::text = $2`, [orgId, String(query.installation)])).rows[0]);
  if (!site) throw new WebsiteError(404, 'Installation not found', 'not_found');
  const brand = asBrandLook(site.brand_look);
  return { templates: listPopupTemplates({ language, origin: site.origin, brand: query.colours === 'template' ? null : brand }), hasLook: brand !== null };
}
