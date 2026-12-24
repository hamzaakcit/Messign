import type { Condition, Moment, Reason } from './customerExample';
import type { ProductPageContent } from './ProductPage';
import { sharedCopy } from './sharedCopy';

export const customerSteps = ['record', 'segment', 'message'] as const;
export type CustomerStep = typeof customerSteps[number];

const en = sharedCopy.en;
const tr = sharedCopy.tr;

const enPage: ProductPageContent = {
  title: 'Customer Intelligence | Messign',
  hero: {
    kicker: 'Messign Engage · Customer Intelligence',
    headline: 'Know who you are writing to, and why.',
    lede: 'Keep each customer’s orders, consent and messages in one record, and build segments from what is in it.',
    notice: 'An illustration with invented customers. Nothing you press is sent or stored.',
    demo: en.demo,
    access: en.access,
  },
  experience: {
    title: 'Follow one customer.',
    text: 'Alex buys from Auréa Skin, a fictional skincare brand. Change something in the record and see who joins a segment and whether a message goes out.',
    example: 'Example with invented customers',
  },
  capabilities: {
    title: 'What you work with.',
    groups: [
      {
        id: 'record', owner: 'Messign Engage', title: 'The customer’s record',
        items: [
          'Find a customer by email or by your own customer number.',
          'See recent events, such as orders.',
          'Follow each journey step by step.',
          'See current and earlier addresses.',
        ],
      },
      {
        id: 'consent', owner: 'Messign Engage', title: 'Consent',
        items: [
          'Consent is kept for each channel.',
          'Each change keeps its date and source.',
          'Unsubscribing is written to the record.',
          'Suppressed addresses are listed with the reason.',
        ],
      },
      {
        id: 'segments', owner: 'Messign Engage', title: 'Segments',
        items: [
          'Combine customer details, orders and consent.',
          'Use order count, spending and days since an order.',
          'Count the customers before you save.',
          'Each change to a segment is a new version.',
        ],
      },
      {
        id: 'decisions', owner: 'Messign Engage', title: 'Message decisions',
        items: [
          'See why a message was sent, delayed or blocked.',
          'See the consent that applied at the time.',
          'Follow what happened after sending.',
          'Read it in plain words, without a report.',
        ],
      },
    ],
  },
  useCases: {
    title: 'Where a team might use it.',
    items: [
      { title: 'Thank your best customers', text: 'Choose by spending in the last year and by email consent.', flow: ['Spending', 'Email consent', 'Segment'] },
      { title: 'Notice who has gone quiet', text: 'Choose customers whose last order is some time ago.', flow: ['Last order', 'Segment', 'Journey'] },
      { title: 'Answer “why did I get this?”', text: 'Open the customer and read the message with its consent and checks.', flow: ['Customer', 'Message', 'Reason'] },
    ],
  },
  faq: {
    title: en.faqTitle,
    items: [
      {
        question: 'How does our customer data get in?', answer: 'Your system sends customers, consent and events through the API, or they are loaded from a CSV file. An admin can also add one customer by hand. There is no upload screen for files in the app yet.',
        link: { route: 'developers', label: 'Read the developer pages' },
      },
      { question: 'Does it predict who will buy or leave?', answer: 'No. Segments use what is in the record. There are no predictions or scores.' },
      { question: 'Does the record show what a customer did on our website?', answer: 'It shows the events your system sends for that customer. Visits recorded by the website script are kept separately, without a name.' },
      { question: 'When is a segment worked out?', answer: 'When it is used. A customer who no longer meets the conditions is not in it the next time.' },
      { question: 'Can we edit a customer in Messign?', answer: 'An admin can add a customer, with a note of where they agreed. After that the record is for reading: changes come from your system, or from the customer when they unsubscribe.' },
      en.accessQuestion,
    ],
  },
  related: { title: en.relatedTitle, items: [en.related.journeys, en.related.email, en.related.onSite] },
  close: en.close,
};

const trPage: ProductPageContent = {
  title: 'Müşteri Analizi | Messign',
  hero: {
    kicker: 'Messign Engage · Müşteri Analizi',
    headline: 'Kime, neden yazdığınızı bilin.',
    lede: 'Her müşterinin siparişlerini, izinlerini ve mesajlarını tek kayıtta tutun, segmentleri bu kayıttaki bilgilerle kurun.',
    notice: 'Kurgusal müşterilerle hazırlanmış bir anlatımdır. Bastığınız hiçbir şey gönderilmez veya saklanmaz.',
    demo: tr.demo,
    access: tr.access,
  },
  experience: {
    title: 'Tek bir müşteriyi izleyin.',
    text: 'Deniz, kurgusal cilt bakım markası Auréa Skin’den alışveriş yapıyor. Kayıtta bir şeyi değiştirin; segmente kimin girdiğini ve mesajın gidip gitmediğini görün.',
    example: 'Kurgusal müşterilerle örnek',
  },
  capabilities: {
    title: 'Neyle çalışırsınız.',
    groups: [
      {
        id: 'record', owner: 'Messign Engage', title: 'Müşterinin kaydı',
        items: [
          'Müşteriyi e-postayla veya kendi müşteri numaranızla bulun.',
          'Siparişler gibi son olayları görün.',
          'Her yolculuğu adım adım izleyin.',
          'Güncel ve önceki adresleri görün.',
        ],
      },
      {
        id: 'consent', owner: 'Messign Engage', title: 'İzinler',
        items: [
          'İzin her kanal için ayrı tutulur.',
          'Her değişikliğin tarihi ve kaynağı saklanır.',
          'Abonelikten çıkma kayda yazılır.',
          'Engelli adresler nedeniyle birlikte listelenir.',
        ],
      },
      {
        id: 'segments', owner: 'Messign Engage', title: 'Segmentler',
        items: [
          'Müşteri bilgisi, sipariş ve izinleri birleştirin.',
          'Sipariş sayısı, harcama ve son siparişten geçen günü kullanın.',
          'Kaydetmeden önce müşterileri sayın.',
          'Segmentteki her değişiklik yeni bir sürümdür.',
        ],
      },
      {
        id: 'decisions', owner: 'Messign Engage', title: 'Mesaj kararları',
        items: [
          'Mesajın neden gönderildiğini, ertelendiğini veya engellendiğini görün.',
          'O anda geçerli olan izni görün.',
          'Gönderimden sonra ne olduğunu izleyin.',
          'Rapor hazırlamadan, sade sözcüklerle okuyun.',
        ],
      },
    ],
  },
  useCases: {
    title: 'Bir ekip nerede kullanabilir.',
    items: [
      { title: 'En iyi müşterilerinize teşekkür edin', text: 'Son bir yıldaki harcamaya ve e-posta iznine göre seçin.', flow: ['Harcama', 'E-posta izni', 'Segment'] },
      { title: 'Sessizleşenleri fark edin', text: 'Son siparişinin üzerinden zaman geçen müşterileri seçin.', flow: ['Son sipariş', 'Segment', 'Yolculuk'] },
      { title: '“Bu bana neden geldi?” sorusunu yanıtlayın', text: 'Müşteriyi açın, mesajı izni ve kontrolleriyle birlikte okuyun.', flow: ['Müşteri', 'Mesaj', 'Neden'] },
    ],
  },
  faq: {
    title: tr.faqTitle,
    items: [
      {
        question: 'Müşteri verimiz nasıl gelir?', answer: 'Sisteminiz müşterileri, izinleri ve olayları API ile gönderir ya da bunlar bir CSV dosyasından yüklenir. Bir yönetici tek bir müşteriyi elle de ekleyebilir. Uygulamada dosyalar için henüz bir yükleme ekranı yok.',
        link: { route: 'developers', label: 'Geliştirici sayfalarını okuyun' },
      },
      { question: 'Kimin satın alacağını veya ayrılacağını tahmin eder mi?', answer: 'Hayır. Segmentler kayıttaki bilgileri kullanır. Tahmin veya puan yoktur.' },
      { question: 'Kayıt, müşterinin web sitemizde ne yaptığını gösterir mi?', answer: 'Sisteminizin o müşteri için gönderdiği olayları gösterir. Web sitesi kodunun kaydettiği ziyaretler ayrı ve adsız tutulur.' },
      { question: 'Segment ne zaman hesaplanır?', answer: 'Kullanıldığı anda. Koşulları artık karşılamayan müşteri bir sonraki seferde segmentte olmaz.' },
      { question: 'Messign’de müşteriyi düzenleyebilir miyiz?', answer: 'Bir yönetici, iznin nerede verildiğini not ederek müşteri ekleyebilir. Sonrasında kayıt okumak içindir: değişiklikler sisteminizden ya da abonelikten çıktığında müşteriden gelir.' },
      tr.accessQuestion,
    ],
  },
  related: { title: tr.relatedTitle, items: [tr.related.journeys, tr.related.email, tr.related.onSite] },
  close: tr.close,
};

const enDemo = {
  visualLabel: 'Illustration: orders and consent from the store arrive in one customer record, which places the customer in a segment.',
  flow: { start: 'Your store · customers, consent, events', startText: 'Sent through the API', end: 'A segment', endText: 'Last order 45 days ago, email consent' },
  stepsLabel: 'Steps of the example',
  steps: { record: 'Customer', segment: 'Segment', message: 'Message' } satisfies Record<CustomerStep, string>,
  owners: { record: 'Messign Engage · customer record', segment: 'Messign Engage · segment', message: 'Messign Engage · message checks' } satisfies Record<CustomerStep, string>,
  next: { record: 'Next: a segment', segment: 'Next: a message', message: 'Start again' } satisfies Record<CustomerStep, string>,
  currency: 'EUR',
  jarPrice: 48,
  record: {
    title: 'Alex’s record, in one place.',
    text: 'Act as Alex. The record keeps each change, and the next two steps use it.',
    actLabel: 'What Alex does',
    order: 'Order a jar',
    unsubscribe: 'Unsubscribe from email',
    reset: 'Reset',
    contact: 'alex@example.com · Alex, a sample customer',
    consentLabel: 'Marketing consent',
    emailYes: 'Email: agreed',
    emailNo: 'Email: withdrawn',
    whatsappNo: 'WhatsApp: no consent',
    historyLabel: 'History',
    today: 'today',
    unsubscribed: 'Email consent withdrawn, by unsubscribe link',
    history: [
      ['order_completed', '45 days ago'],
      ['order_completed', '130 days ago'],
      ['Email consent given, sent by the store', '130 days ago'],
    ] as ReadonlyArray<readonly [string, string]>,
  },
  segment: {
    title: 'Choose by what is in the record.',
    text: 'Switch conditions on and off and watch the count.',
    combineLabel: 'How the conditions combine',
    combine: { all: 'Meets all', any: 'Meets any' },
    conditionsLabel: 'Conditions',
    conditions: {
      spent: 'Spent at least {amount} in the last year',
      quiet: 'More than {days} days since the last order',
      consent: 'Has email consent',
    } satisfies Record<Condition, string>,
    count: '{count} of {total} sample customers',
    empty: 'Choose at least one condition.',
    followed: '{id} · Alex',
    inIt: 'In the segment',
    daysAgo: 'last order {days} days ago',
    orderedToday: 'last order today',
  },
  message: {
    title: 'Would this message go out?',
    text: 'A marketing email to Alex is checked just before sending. Change the moment or the consent.',
    momentLabel: 'When it is sent',
    moments: { day: 'Tuesday 14:00', night: 'Tuesday 23:30', third: 'Third email this week' } satisfies Record<Moment, string>,
    agreed: 'Alex has email consent',
    name: 'Email: a calmer evening',
    decisions: { sent: 'Sent', later: 'Sent later', blocked: 'Blocked' },
    checks: {
      suppressed: ['The address is not suppressed', 'The address is suppressed'],
      no_consent: ['Marketing consent on record', 'No marketing consent'],
      quiet_hours: ['Outside quiet hours', 'Quiet hours: waits until morning'],
      frequency_cap: ['Under the frequency limit', 'Frequency limit reached'],
    } satisfies Record<Reason, readonly [string, string]>,
    note: 'Sample settings: quiet hours at night, two marketing emails a week. The budget is checked too.',
  },
  pictures: { journey: 'In a journey', spent: 'Spent in the last year', count: 'Count first' },
};

const trDemo: typeof enDemo = {
  visualLabel: 'Temsili anlatım: mağazadan gelen siparişler ve izinler tek müşteri kaydında toplanır, kayıt müşteriyi bir segmente yerleştirir.',
  flow: { start: 'Mağazanız · müşteriler, izinler, olaylar', startText: 'API ile gönderilir', end: 'Bir segment', endText: 'Son sipariş 45 gün önce, e-posta izni var' },
  stepsLabel: 'Örneğin adımları',
  steps: { record: 'Müşteri', segment: 'Segment', message: 'Mesaj' },
  owners: { record: 'Messign Engage · müşteri kaydı', segment: 'Messign Engage · segment', message: 'Messign Engage · mesaj kontrolleri' },
  next: { record: 'Sıradaki: segment', segment: 'Sıradaki: mesaj', message: 'Baştan başlayın' },
  currency: 'TRY',
  jarPrice: 1200,
  record: {
    title: 'Deniz’in kaydı tek yerde.',
    text: 'Deniz gibi davranın. Kayıt her değişikliği saklar, sonraki iki adım da onu kullanır.',
    actLabel: 'Deniz ne yapıyor',
    order: 'Bir kavanoz sipariş et',
    unsubscribe: 'E-posta aboneliğinden çık',
    reset: 'Sıfırla',
    contact: 'deniz@example.com · Deniz, örnek müşteri',
    consentLabel: 'Pazarlama izni',
    emailYes: 'E-posta: izin var',
    emailNo: 'E-posta: izin geri çekildi',
    whatsappNo: 'WhatsApp: izin yok',
    historyLabel: 'Geçmiş',
    today: 'bugün',
    unsubscribed: 'E-posta izni abonelikten çıkma bağlantısıyla geri çekildi',
    history: [
      ['order_completed', '45 gün önce'],
      ['order_completed', '130 gün önce'],
      ['E-posta izni verildi, mağaza gönderdi', '130 gün önce'],
    ],
  },
  segment: {
    title: 'Kayıttaki bilgilere göre seçin.',
    text: 'Koşulları açıp kapatın, sayının değişmesini izleyin.',
    combineLabel: 'Koşullar nasıl birleşir',
    combine: { all: 'Hepsini karşılayan', any: 'Birini karşılayan' },
    conditionsLabel: 'Koşullar',
    conditions: {
      spent: 'Son bir yılda en az {amount} harcadı',
      quiet: 'Son siparişin üzerinden {days} günden fazla geçti',
      consent: 'E-posta izni var',
    },
    count: '{total} örnek müşteriden {count} kişi',
    empty: 'En az bir koşul seçin.',
    followed: '{id} · Deniz',
    inIt: 'Segmentte',
    daysAgo: 'son sipariş {days} gün önce',
    orderedToday: 'son sipariş bugün',
  },
  message: {
    title: 'Bu mesaj gider miydi?',
    text: 'Deniz’e gidecek bir pazarlama e-postası gönderimden hemen önce kontrol edilir. Zamanı veya izni değiştirin.',
    momentLabel: 'Ne zaman gönderiliyor',
    moments: { day: 'Salı 14.00', night: 'Salı 23.30', third: 'Bu haftanın üçüncü e-postası' },
    agreed: 'Deniz’in e-posta izni var',
    name: 'E-posta: daha sakin bir akşam',
    decisions: { sent: 'Gönderildi', later: 'Sonra gönderilir', blocked: 'Engellendi' },
    checks: {
      suppressed: ['Adres engelli değil', 'Adres engelli'],
      no_consent: ['Pazarlama izni kayıtlı', 'Pazarlama izni yok'],
      quiet_hours: ['Sessiz saatlerin dışında', 'Sessiz saatler: sabahı bekler'],
      frequency_cap: ['Sıklık sınırının altında', 'Sıklık sınırına ulaşıldı'],
    },
    note: 'Örnek ayarlar: gece sessiz saatler, haftada iki pazarlama e-postası. Bütçe de kontrol edilir.',
  },
  pictures: { journey: 'Yolculukta', spent: 'Son bir yılda harcama', count: 'Önce sayın' },
};

export const customerCopy = { en: { page: enPage, demo: enDemo }, tr: { page: trPage, demo: trDemo } };
export type CustomerDemoCopy = typeof enDemo;
