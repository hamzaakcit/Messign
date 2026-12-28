import type { ProductPageContent } from './ProductPage';
import { sharedCopy } from './sharedCopy';

export const whatsappSteps = ['template', 'chat', 'results'] as const;
export type WhatsappStep = typeof whatsappSteps[number];

const en = sharedCopy.en;
const tr = sharedCopy.tr;

const enPage: ProductPageContent = {
  title: 'WhatsApp Business | Messign',
  hero: {
    kicker: 'Messign Engage · WhatsApp Business',
    headline: 'A WhatsApp message they can act on.',
    lede: 'Send templates Meta has approved from your own WhatsApp Business account, to customers who agreed, with a button that takes them back to your store.',
    notice: 'An illustration with sample data. No message is sent from this page, and it is not connected to WhatsApp.',
    demo: en.demo,
    access: en.access,
  },
  experience: {
    title: 'Follow one cart, from reminder to order.',
    text: 'A cart reminder for Auréa Skin, a fictional skincare brand, in three steps. Tap the buttons as the customer would.',
    example: 'Illustrative example',
  },
  capabilities: {
    title: 'What you work with.',
    groups: [
      {
        id: 'templates', owner: 'Messign Engage', title: 'Approved templates',
        items: [
          'Pick from the templates Meta lists for your account, with their status.',
          'Say which customer or event value fills each part, with fallback text.',
          'Use a text header and a link button, as approved.',
          'Draft the wording with Lucy before you submit it to Meta.',
        ],
      },
      {
        id: 'journeys', owner: 'Messign Engage', title: 'Campaigns and journeys',
        items: [
          'Send one template to a segment.',
          'Start a journey from a store event, such as a cart.',
          'Wait for an order, and stop reminding once it arrives.',
          'Journeys are approved before they start.',
        ],
      },
      {
        id: 'checks', owner: 'Messign Engage', title: 'Checks before sending',
        items: [
          'WhatsApp consent and a phone number are needed for marketing.',
          'A stop request opts the customer out.',
          'Quiet hours, frequency limits and a monthly budget apply.',
          'Messages over your account’s daily limit wait.',
        ],
      },
      {
        id: 'results', owner: 'Messign Engage', title: 'Results',
        items: [
          'See what was sent or delivered.',
          'See what failed or was blocked, and why.',
          'Hold part of the audience back to compare.',
          'Each customer’s record keeps their message history.',
        ],
      },
    ],
  },
  useCases: {
    title: 'Where a team might use it.',
    items: [
      { title: 'Remind someone about a cart', text: 'Start from a cart event and link each person back to their own cart.', flow: ['Cart event', 'Journey', 'Template with a link button'] },
      { title: 'Tell past buyers about something new', text: 'Choose customers by their order history and send one template.', flow: ['Order history', 'Segment with WhatsApp consent', 'One campaign'] },
      { title: 'Confirm an order', text: 'Send a utility template when your store reports that an order was placed.', flow: ['Order event', 'Journey', 'Utility template'] },
    ],
  },
  faq: {
    title: en.faqTitle,
    items: [
      { question: 'Do we need our own WhatsApp Business account?', answer: 'Yes. Messages go from your own WhatsApp Business account and number. Business verification and template approval happen with Meta.' },
      { question: 'Can we write any message we like?', answer: 'A marketing message uses a template that Meta has approved. You write it in WhatsApp Manager, and Messign fills in its values.' },
      { question: 'What happens when a customer replies?', answer: 'Messign reads replies for requests to stop, such as STOP or İPTAL, and records them as opt-outs. It is not a chat inbox, so other replies are not answered from Messign.' },
      { question: 'How many people can one campaign reach?', answer: 'Meta limits how many new customers an account can start a conversation with in 24 hours, beginning at 250. Messages over your account’s limit wait for the next window.' },
      en.accessQuestion,
    ],
  },
  related: { title: en.relatedTitle, items: [en.related.email, en.related.lucy, en.related.developers] },
  close: en.close,
};

const trPage: ProductPageContent = {
  title: 'WhatsApp Business | Messign',
  hero: {
    kicker: 'Messign Engage · WhatsApp Business',
    headline: 'Dokunup devam edebilecekleri bir WhatsApp mesajı.',
    lede: 'Meta onaylı şablonları kendi WhatsApp Business hesabınızdan, izin veren müşterilere gönderin; mesajdaki düğme onları mağazanıza geri götürsün.',
    notice: 'Örnek verilerle hazırlanmış temsili bir anlatımdır. Bu sayfadan hiçbir mesaj gönderilmez ve WhatsApp’a bağlı değildir.',
    demo: tr.demo,
    access: tr.access,
  },
  experience: {
    title: 'Tek bir sepeti hatırlatmadan siparişe izleyin.',
    text: 'Kurgusal cilt bakım markası Auréa Skin için bir sepet hatırlatması, üç adımda. Düğmelere müşteri gibi dokunun.',
    example: 'Temsili örnek',
  },
  capabilities: {
    title: 'Neyle çalışırsınız.',
    groups: [
      {
        id: 'templates', owner: 'Messign Engage', title: 'Onaylı şablonlar',
        items: [
          'Meta’nın hesabınız için listelediği şablonları durumlarıyla birlikte seçin.',
          'Her alanı hangi müşteri veya olay değerinin dolduracağını, yedek metinle belirleyin.',
          'Onaylandığı hâliyle metin başlığı ve bağlantı düğmesi kullanın.',
          'Meta’ya göndermeden önce metni Lucy ile taslak hâline getirin.',
        ],
      },
      {
        id: 'journeys', owner: 'Messign Engage', title: 'Kampanyalar ve yolculuklar',
        items: [
          'Bir segmente tek bir şablon gönderin.',
          'Sepet gibi bir mağaza olayından yolculuk başlatın.',
          'Siparişi bekleyin; sipariş gelince hatırlatmayı bırakın.',
          'Yolculuklar başlamadan önce onaylanır.',
        ],
      },
      {
        id: 'checks', owner: 'Messign Engage', title: 'Gönderim öncesi kontroller',
        items: [
          'Pazarlama için WhatsApp izni ve telefon numarası gerekir.',
          'Durdurma isteği müşteriyi listeden çıkarır.',
          'Sessiz saatler, sıklık sınırı ve aylık bütçe uygulanır.',
          'Hesabınızın günlük sınırını aşan mesajlar bekler.',
        ],
      },
      {
        id: 'results', owner: 'Messign Engage', title: 'Sonuçlar',
        items: [
          'Neyin gönderildiğini veya teslim edildiğini görün.',
          'Neyin başarısız olduğunu veya engellendiğini, nedeniyle görün.',
          'Karşılaştırma için kitlenin bir bölümünü dışarıda bırakın.',
          'Her müşterinin kaydında mesaj geçmişi durur.',
        ],
      },
    ],
  },
  useCases: {
    title: 'Bir ekip nerede kullanabilir.',
    items: [
      { title: 'Sepeti hatırlatın', text: 'Bir sepet olayından başlayın ve herkesi kendi sepetine geri götürün.', flow: ['Sepet olayı', 'Yolculuk', 'Bağlantı düğmeli şablon'] },
      { title: 'Daha önce alışveriş edenlere yeniliği duyurun', text: 'Müşterileri sipariş geçmişine göre seçin ve tek bir şablon gönderin.', flow: ['Sipariş geçmişi', 'WhatsApp izni olan segment', 'Tek kampanya'] },
      { title: 'Siparişi onaylayın', text: 'Mağazanız siparişin verildiğini bildirdiğinde bir bilgilendirme şablonu gönderin.', flow: ['Sipariş olayı', 'Yolculuk', 'Bilgilendirme şablonu'] },
    ],
  },
  faq: {
    title: tr.faqTitle,
    items: [
      { question: 'Kendi WhatsApp Business hesabımız gerekli mi?', answer: 'Evet. Mesajlar kendi WhatsApp Business hesabınızdan ve numaranızdan gider. İşletme doğrulaması ve şablon onayı Meta tarafında yapılır.' },
      { question: 'İstediğimiz mesajı yazabilir miyiz?', answer: 'Pazarlama mesajı, Meta’nın onayladığı bir şablonla gönderilir. Şablonu WhatsApp Manager’da yazarsınız, Messign değerlerini doldurur.' },
      { question: 'Müşteri yanıt yazarsa ne olur?', answer: 'Messign yanıtları STOP veya İPTAL gibi durdurma istekleri için okur ve bunları izin geri çekme olarak kaydeder. Bir sohbet gelen kutusu değildir; diğer yanıtlar Messign’den cevaplanmaz.' },
      { question: 'Bir kampanya kaç kişiye ulaşabilir?', answer: 'Meta, bir hesabın 24 saat içinde sohbet başlatabileceği yeni müşteri sayısını sınırlar; başlangıç sınırı 250’dir. Hesabınızın sınırını aşan mesajlar sonraki pencereyi bekler.' },
      tr.accessQuestion,
    ],
  },
  related: { title: tr.relatedTitle, items: [tr.related.email, tr.related.lucy, tr.related.developers] },
  close: tr.close,
};

const enDemo = {
  visualLabel: 'Illustration: a cart event at the store becomes a WhatsApp reminder with a button back to the cart, followed by an order.',
  flow: { start: 'Your store · cart event', startText: 'Lavender Night Cream left in a cart', end: 'Your store · order event', endText: 'Order placed, so the reminders stop' },
  stepsLabel: 'Steps of the example',
  steps: { template: 'Template', chat: 'Conversation', results: 'Results' } satisfies Record<WhatsappStep, string>,
  owners: { template: 'Messign Engage · template', chat: 'Messign Engage · journey', results: 'Messign Engage · sending' } satisfies Record<WhatsappStep, string>,
  next: { template: 'Next: the conversation', chat: 'See the example results', results: 'Start again' } satisfies Record<WhatsappStep, string>,
  brand: 'Auréa Skin',
  account: 'Business account',
  product: 'Lavender Night Cream',
  imageAlt: 'A jar of lavender night cream',
  header: 'Your cart is waiting',
  greetingBefore: 'Hello ',
  greetingAfter: ',',
  bodyBefore: 'your ',
  bodyAfter: ' is still in your cart.',
  cartButton: 'Return to your cart',
  stopButton: 'Stop',
  template: {
    title: 'Fill an approved template.',
    text: 'The wording is approved in WhatsApp Manager. In Messign you say what fills each value.',
    nameLabel: 'First name in the sample profile',
    sampleName: 'Alex',
    fallback: 'there',
    useFallback: 'Use fallback text when the name is missing',
    approved: 'Approved at Meta',
    viewLabel: 'Show the message',
    written: 'As written',
    filled: 'As the customer reads it',
    valuesLabel: 'What fills it',
    values: [['{{1}}', 'Customer field · first_name'], ['{{2}}', 'Event value · product'], ['Link', 'Event value · cart_id']],
    blocked: 'The name is missing and there is no fallback, so this message is blocked instead of going out with a gap.',
  },
  chat: {
    title: 'Answer as the customer would.',
    text: 'Tap a button on the phone.',
    traceLabel: 'What happens',
    trace: [
      'Your store sends a cart event',
      'The journey sends the approved template',
      'The customer orders on your site',
      'Your store sends the order event',
      'The journey sends a confirmation',
    ],
    optedOut: 'Recorded as an opt-out: no more WhatsApp marketing to this number.',
    reset: 'Start the conversation again',
    phoneLabel: 'Simulated phone',
    storeBar: 'aurea.example · your store',
    inCart: '1 in your cart',
    order: 'Place the order',
    back: 'Back to the chat',
    confirmation: 'Thank you, {name}. Your order is in. We will write when it is on its way.',
    today: 'Today',
    blocked: 'Nothing arrives: this message is blocked because the name is missing.',
  },
  results: {
    title: 'Read what happened.',
    sample: 'Sample numbers for one send to a segment, not a real campaign.',
    total: '{count} customers with WhatsApp consent and a number',
    sent: 'Sent or delivered',
    failed: 'Failed',
    blocked: 'Blocked before sending',
    waiting: 'Waiting for the next window',
    heldOut: 'Held back, no message by design',
    suppressed: 'Suppressed number: {count}',
    capped: 'Frequency limit: {count}',
    checksTitle: 'Checked before each message',
    checks: ['WhatsApp consent', 'Template approved', 'Suppressed numbers', 'Quiet hours', 'Frequency limit', 'Monthly budget', 'Daily account limit'],
  },
  pictures: { approved: 'Approved', wait: 'Wait for the order', suppressed: 'Suppressed number', sent: 'Sent', waiting: 'Waiting' },
};

const trDemo: typeof enDemo = {
  visualLabel: 'Temsili anlatım: mağazadaki sepet olayı, sepete dönen düğmeli bir WhatsApp hatırlatmasına dönüşür ve ardından sipariş gelir.',
  flow: { start: 'Mağazanız · sepet olayı', startText: 'Lavantalı Gece Kremi sepette kaldı', end: 'Mağazanız · sipariş olayı', endText: 'Sipariş verildi, hatırlatma durur' },
  stepsLabel: 'Örneğin adımları',
  steps: { template: 'Şablon', chat: 'Sohbet', results: 'Sonuçlar' },
  owners: { template: 'Messign Engage · şablon', chat: 'Messign Engage · yolculuk', results: 'Messign Engage · gönderim' },
  next: { template: 'Sıradaki: sohbet', chat: 'Örnek sonuçları görün', results: 'Baştan başlayın' },
  brand: 'Auréa Skin',
  account: 'İşletme hesabı',
  product: 'Lavantalı Gece Kremi',
  imageAlt: 'Lavantalı gece kremi kavanozu',
  header: 'Sepetiniz sizi bekliyor',
  greetingBefore: 'Merhaba ',
  greetingAfter: ',',
  bodyBefore: '',
  bodyAfter: ' sepetinizde duruyor.',
  cartButton: 'Sepete dön',
  stopButton: 'İptal',
  template: {
    title: 'Onaylı bir şablonu doldurun.',
    text: 'Metin WhatsApp Manager’da onaylanır. Messign’de her değeri neyin dolduracağını siz belirlersiniz.',
    nameLabel: 'Örnek profildeki ad',
    sampleName: 'Deniz',
    fallback: 'değerli müşterimiz',
    useFallback: 'Ad eksikse yedek metni kullan',
    approved: 'Meta onaylı',
    viewLabel: 'Mesajı göster',
    written: 'Yazıldığı gibi',
    filled: 'Müşterinin okuduğu gibi',
    valuesLabel: 'Neyle dolar',
    values: [['{{1}}', 'Müşteri alanı · first_name'], ['{{2}}', 'Olay değeri · product'], ['Bağlantı', 'Olay değeri · cart_id']],
    blocked: 'Ad eksik ve yedek metin yok; bu mesaj boşlukla gitmek yerine engellenir.',
  },
  chat: {
    title: 'Müşteri gibi yanıtlayın.',
    text: 'Telefondaki bir düğmeye dokunun.',
    traceLabel: 'Neler oluyor',
    trace: [
      'Mağazanız sepet olayını gönderir',
      'Yolculuk onaylı şablonu gönderir',
      'Müşteri sitenizden sipariş verir',
      'Mağazanız sipariş olayını gönderir',
      'Yolculuk onay mesajını gönderir',
    ],
    optedOut: 'İzin geri çekme olarak kaydedildi: bu numaraya artık WhatsApp pazarlama mesajı gitmez.',
    reset: 'Sohbeti baştan başlatın',
    phoneLabel: 'Temsili telefon',
    storeBar: 'aurea.example · mağazanız',
    inCart: 'Sepetinizde 1 adet',
    order: 'Siparişi ver',
    back: 'Sohbete dön',
    confirmation: 'Teşekkürler {name}. Siparişiniz alındı. Yola çıktığında yazacağız.',
    today: 'Bugün',
    blocked: 'Hiçbir şey ulaşmaz: ad eksik olduğu için mesaj engellendi.',
  },
  results: {
    title: 'Ne olduğunu okuyun.',
    sample: 'Bir segmente yapılan tek gönderimin örnek sayılarıdır, gerçek bir kampanya değildir.',
    total: 'WhatsApp izni ve numarası olan {count} müşteri',
    sent: 'Gönderildi veya teslim edildi',
    failed: 'Başarısız',
    blocked: 'Gönderimden önce engellendi',
    waiting: 'Sonraki pencereyi bekliyor',
    heldOut: 'Bilerek mesaj almayan grup',
    suppressed: 'Engelli numara: {count}',
    capped: 'Sıklık sınırı: {count}',
    checksTitle: 'Her mesajdan önce kontrol edilenler',
    checks: ['WhatsApp izni', 'Şablon onayı', 'Engelli numaralar', 'Sessiz saatler', 'Sıklık sınırı', 'Aylık bütçe', 'Günlük hesap sınırı'],
  },
  pictures: { approved: 'Onaylı', wait: 'Siparişi bekle', suppressed: 'Engelli numara', sent: 'Gönderilen', waiting: 'Bekleyen' },
};

export const whatsappCopy = { en: { page: enPage, demo: enDemo }, tr: { page: trPage, demo: trDemo } };
export type WhatsappDemoCopy = typeof enDemo;
