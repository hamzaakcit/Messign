import type { JourneyKind } from './journeyExample';
import type { ProductPageContent } from './ProductPage';
import { sharedCopy } from './sharedCopy';

export const journeySteps = ['build', 'week', 'results'] as const;
export type JourneyStep = typeof journeySteps[number];

const en = sharedCopy.en;
const tr = sharedCopy.tr;

const enPage: ProductPageContent = {
  title: 'Customer Journeys | Messign',
  hero: {
    kicker: 'Messign Engage · Customer Journeys',
    headline: 'Follow up, and know when to stop.',
    lede: 'Start from something a customer did, wait, choose the next step, and end the journey when they order.',
    notice: 'A simulation with sample data. Nothing is scheduled or sent from this page.',
    demo: en.demo,
    access: en.access,
  },
  experience: {
    title: 'Watch a week go by in a minute.',
    text: 'Set up a journey for Auréa Skin, a fictional skincare brand, then move the days forward and place an order when you like.',
    example: 'Simulated example',
  },
  capabilities: {
    title: 'What you work with.',
    groups: [
      {
        id: 'start', owner: 'Messign Engage', title: 'What starts it',
        items: [
          'An event from your store, such as a cart.',
          'A segment, checked on a schedule.',
          'A date in the customer’s record, such as an anniversary.',
          'A call from your own system.',
        ],
      },
      {
        id: 'steps', owner: 'Messign Engage', title: 'What it does',
        items: [
          'Send an email or a WhatsApp template.',
          'Wait for a time, or for an event with a limit.',
          'Branch on customer details and consent.',
          'Use WhatsApp if the customer can get it, otherwise email.',
        ],
      },
      {
        id: 'control', owner: 'Messign Engage', title: 'Who controls it',
        items: [
          'Every change is a draft first.',
          'An admin approves it, then activates it.',
          'An order can end the journey for that customer.',
          'Stop a journey for everyone in it.',
        ],
      },
      {
        id: 'results', owner: 'Messign Engage', title: 'What it changed',
        items: [
          'Hold back a group that gets no messages.',
          'Compare orders after 24 hours, 72 hours or 7 days.',
          'See how certain the difference is.',
          'See revenue per customer, from the orders you send.',
        ],
      },
    ],
  },
  useCases: {
    title: 'Where a team might use it.',
    items: [
      { title: 'Remind about a cart', text: 'Wait a little, write once, write once more, and stop at the order.', flow: ['Cart event', 'Wait', 'Email', 'Order ends it'] },
      { title: 'Welcome a new customer', text: 'Say hello after sign-up and follow with one useful message.', flow: ['Sign-up event', 'Email', 'Wait', 'Second message'] },
      { title: 'Write before a special date', text: 'Start a few days before a date in the customer’s record, once a year.', flow: ['Customer date', 'Days before', 'One message'] },
    ],
  },
  faq: {
    title: en.faqTitle,
    items: [
      { question: 'Is there a drag-and-drop canvas?', answer: 'No. You build a journey as a list of steps in a form, with branches that point to other steps.' },
      { question: 'Can we fast-forward a journey in Messign?', answer: 'No. The seven-day clock is an illustration on this page. In Messign, waits take the time you set.' },
      { question: 'Can a journey react to an opened email?', answer: 'No. Messign does not record email opens or clicks. A journey reacts to the events your store sends, such as an order.' },
      { question: 'Which channels can a journey use?', answer: 'Email and WhatsApp. SMS and web push are not journey steps today.' },
      { question: 'Can a journey message someone who has not agreed?', answer: 'Each marketing message is checked before it goes out: consent, suppressed addresses, quiet hours, a frequency limit and your budget.' },
      {
        question: 'Can Lucy build a journey from a prompt?', answer: 'Not today. Your team sets up the steps.',
        link: { route: 'lucy', label: 'See what Lucy does' },
      },
      en.accessQuestion,
    ],
  },
  related: { title: en.relatedTitle, items: [en.related.intelligence, en.related.email, en.related.whatsapp] },
  close: en.close,
};

const trPage: ProductPageContent = {
  title: 'Müşteri Yolculukları | Messign',
  hero: {
    kicker: 'Messign Engage · Müşteri Yolculukları',
    headline: 'Takip edin, ne zaman duracağınızı bilin.',
    lede: 'Müşterinin yaptığı bir şeyle başlayın, bekleyin, sonraki adımı seçin ve sipariş verince yolculuğu bitirin.',
    notice: 'Örnek verilerle hazırlanmış bir simülasyondur. Bu sayfadan hiçbir şey zamanlanmaz veya gönderilmez.',
    demo: tr.demo,
    access: tr.access,
  },
  experience: {
    title: 'Bir haftayı bir dakikada izleyin.',
    text: 'Kurgusal cilt bakım markası Auréa Skin için bir yolculuk kurun, sonra günleri ilerletin ve istediğiniz gün sipariş verin.',
    example: 'Simülasyon örneği',
  },
  capabilities: {
    title: 'Neyle çalışırsınız.',
    groups: [
      {
        id: 'start', owner: 'Messign Engage', title: 'Ne başlatır',
        items: [
          'Mağazanızdan gelen bir olay, örneğin sepet.',
          'Belirli aralıklarla bakılan bir segment.',
          'Müşteri kaydındaki bir tarih, örneğin yıl dönümü.',
          'Kendi sisteminizden bir çağrı.',
        ],
      },
      {
        id: 'steps', owner: 'Messign Engage', title: 'Ne yapar',
        items: [
          'E-posta veya WhatsApp şablonu gönderir.',
          'Bir süre ya da en fazla belirli bir süre bir olayı bekler.',
          'Müşteri bilgisine ve izne göre dallanır.',
          'Müşteri alabiliyorsa WhatsApp, yoksa e-posta kullanır.',
        ],
      },
      {
        id: 'control', owner: 'Messign Engage', title: 'Kim yönetir',
        items: [
          'Her değişiklik önce taslaktır.',
          'Bir yönetici onaylar, sonra yayına alır.',
          'Sipariş, o müşteri için yolculuğu bitirebilir.',
          'Yolculuğu içindeki herkes için durdurun.',
        ],
      },
      {
        id: 'results', owner: 'Messign Engage', title: 'Neyi değiştirdi',
        items: [
          'Mesaj almayan bir grup ayırın.',
          'Siparişleri 24 saat, 72 saat veya 7 gün sonra karşılaştırın.',
          'Farkın ne kadar kesin olduğunu görün.',
          'Gönderdiğiniz siparişlerden müşteri başına geliri görün.',
        ],
      },
    ],
  },
  useCases: {
    title: 'Bir ekip nerede kullanabilir.',
    items: [
      { title: 'Sepeti hatırlatın', text: 'Biraz bekleyin, bir kez yazın, bir kez daha yazın ve siparişte durun.', flow: ['Sepet olayı', 'Bekleme', 'E-posta', 'Sipariş bitirir'] },
      { title: 'Yeni müşteriye hoş geldin deyin', text: 'Üyelikten sonra selam verin, ardından işe yarar tek bir mesaj gönderin.', flow: ['Üyelik olayı', 'E-posta', 'Bekleme', 'İkinci mesaj'] },
      { title: 'Özel günden önce yazın', text: 'Müşteri kaydındaki bir tarihten birkaç gün önce, yılda bir kez başlayın.', flow: ['Müşteri tarihi', 'Günler öncesi', 'Tek mesaj'] },
    ],
  },
  faq: {
    title: tr.faqTitle,
    items: [
      { question: 'Sürükle-bırak tuvali var mı?', answer: 'Hayır. Yolculuğu bir formda, adım listesi olarak kurarsınız; dallar başka adımlara yönlenir.' },
      { question: 'Messign’de yolculuğu ileri sarabilir miyiz?', answer: 'Hayır. Yedi günlük saat bu sayfadaki bir anlatımdır. Messign’de beklemeler, belirlediğiniz süre kadar sürer.' },
      { question: 'Yolculuk, açılan bir e-postaya tepki verebilir mi?', answer: 'Hayır. Messign e-posta açılmalarını ve tıklamalarını kaydetmez. Yolculuk, mağazanızın gönderdiği sipariş gibi olaylara tepki verir.' },
      { question: 'Yolculukta hangi kanallar kullanılır?', answer: 'E-posta ve WhatsApp. SMS ve web push bugün yolculuk adımı değil.' },
      { question: 'Yolculuk izin vermeyen birine mesaj gönderebilir mi?', answer: 'Her pazarlama mesajı çıkmadan önce kontrol edilir: izin, engelli adresler, sessiz saatler, sıklık sınırı ve bütçeniz.' },
      {
        question: 'Lucy bir komuttan yolculuk kurabilir mi?', answer: 'Bugün hayır. Adımları ekibiniz kurar.',
        link: { route: 'lucy', label: 'Lucy’nin ne yaptığına bakın' },
      },
      tr.accessQuestion,
    ],
  },
  related: { title: tr.relatedTitle, items: [tr.related.intelligence, tr.related.email, tr.related.whatsapp] },
  close: tr.close,
};

const enDemo = {
  visualLabel: 'Illustration: a cart starts a journey with an email, a three-day wait and a second message, and an order ends it.',
  flow: { start: 'Your store · an event', end: 'An order', endText: 'Ends the journey, nothing more is sent' },
  stepsLabel: 'Steps of the example',
  steps: { build: 'Set up', week: 'Seven days', results: 'Results' } satisfies Record<JourneyStep, string>,
  owners: { build: 'Messign Engage · journey', week: 'Illustration on this page · time sped up', results: 'Messign Engage · results' } satisfies Record<JourneyStep, string>,
  next: { build: 'Next: seven days', week: 'See the example results', results: 'Start again' } satisfies Record<JourneyStep, string>,
  journeys: {
    cart: { name: 'Cart reminder', start: 'A cart was left for an hour', first: 'Email: your cream is still here', second: 'WhatsApp if they can get it, otherwise email' },
    welcome: { name: 'Welcome', start: 'A customer signed up', first: 'Email: welcome to Auréa Skin', second: 'WhatsApp if they can get it, otherwise email' },
    winback: { name: 'Win-back', start: 'In the segment “No order in 90 days”', first: 'Email: we kept your ritual', second: 'WhatsApp if they can get it, otherwise email' },
  } satisfies Record<JourneyKind, { name: string; start: string; first: string; second: string }>,
  build: {
    title: 'Choose a journey and its rules.',
    kindLabel: 'Journey',
    kinds: ['Start', 'Message', 'Wait', 'Branch'],
    waitLabel: 'Wait between the two messages',
    waits: { 1: '1 day', 3: '3 days' } as Record<1 | 3, string>,
    waitLine: { 1: 'Wait 1 day', 3: 'Wait 3 days' } as Record<1 | 3, string>,
    stopLabel: 'End the journey when the customer orders',
    hint: 'Any change makes a new draft.',
    stopOn: 'An order ends this journey.',
    stopOff: 'An order does not end this journey.',
    states: { draft: 'Draft', approved: 'Approved', active: 'Active' },
    reviewText: { draft: 'An admin reads the draft first.', approved: 'Approved, not running yet.', active: 'New customers can enter. Sample only: nothing runs.' },
    approve: 'Approve',
    activate: 'Activate',
  },
  week: {
    title: 'Move the days for Alex.',
    text: 'Alex is a sample customer in this journey. Place the order early, late or not at all.',
    agreedLabel: 'Alex agreed to',
    agreed: { email: 'Email only', both: 'Email and WhatsApp' },
    actLabel: 'What happens next',
    nextDay: 'Next day',
    orderButton: 'Alex orders',
    reset: 'Back to day 0',
    daysLabel: 'Days 0 to 7',
    day: 'Day {day}',
    waiting: 'the journey is waiting',
    over: 'the journey has ended',
    secondWhatsapp: 'Second message on WhatsApp',
    secondEmail: 'Second message by email',
    end: 'Last step reached, the journey ends',
    order: 'Alex places an order',
    stopped: 'The order ends the journey, the second message is not sent',
  },
  results: {
    title: 'Did the messages change anything?',
    text: 'One customer in ten was held back and got no messages. Compare the two groups 72 hours after they entered.',
    sizeLabel: 'Customers in the example',
    sample: 'Sample numbers, not the result of a real journey.',
    groups: { journey: 'Journey', holdout: 'Held back, no messages' },
    ordered: '{ordered} of {customers} ordered',
    clear: 'A clear difference',
    unclear: 'No clear difference yet',
    interval: '{difference} points, and with 95% confidence between {low} and {high}.',
  },
  pictures: { segment: 'No order in 90 days', date: '7 days before a date', canGet: 'Can get WhatsApp?', holdout: 'Held back' },
};

const trDemo: typeof enDemo = {
  visualLabel: 'Temsili anlatım: sepet bir yolculuk başlatır; e-posta, üç günlük bekleme ve ikinci mesaj gelir, sipariş yolculuğu bitirir.',
  flow: { start: 'Mağazanız · bir olay', end: 'Sipariş', endText: 'Yolculuğu bitirir, başka mesaj gönderilmez' },
  stepsLabel: 'Örneğin adımları',
  steps: { build: 'Kurulum', week: 'Yedi gün', results: 'Sonuçlar' },
  owners: { build: 'Messign Engage · yolculuk', week: 'Bu sayfadaki temsili anlatım · hızlandırılmış zaman', results: 'Messign Engage · sonuçlar' },
  next: { build: 'Sıradaki: yedi gün', week: 'Örnek sonuçları görün', results: 'Baştan başlayın' },
  journeys: {
    cart: { name: 'Sepet hatırlatma', start: 'Sepet bir saat önce bırakıldı', first: 'E-posta: kreminiz hâlâ burada', second: 'Alabiliyorsa WhatsApp, yoksa e-posta' },
    welcome: { name: 'Hoş geldin', start: 'Bir müşteri üye oldu', first: 'E-posta: Auréa Skin’e hoş geldiniz', second: 'Alabiliyorsa WhatsApp, yoksa e-posta' },
    winback: { name: 'Geri kazanım', start: '“90 gündür sipariş yok” segmentinde', first: 'E-posta: ritüeliniz sizi bekliyor', second: 'Alabiliyorsa WhatsApp, yoksa e-posta' },
  },
  build: {
    title: 'Bir yolculuk ve kurallarını seçin.',
    kindLabel: 'Yolculuk',
    kinds: ['Başlangıç', 'Mesaj', 'Bekleme', 'Dallanma'],
    waitLabel: 'İki mesaj arasındaki bekleme',
    waits: { 1: '1 gün', 3: '3 gün' },
    waitLine: { 1: '1 gün bekle', 3: '3 gün bekle' },
    stopLabel: 'Müşteri sipariş verince yolculuğu bitir',
    hint: 'Her değişiklik yeni bir taslak oluşturur.',
    stopOn: 'Sipariş bu yolculuğu bitirir.',
    stopOff: 'Sipariş bu yolculuğu bitirmez.',
    states: { draft: 'Taslak', approved: 'Onaylandı', active: 'Yayında' },
    reviewText: { draft: 'Taslağı önce bir yönetici okur.', approved: 'Onaylandı, henüz çalışmıyor.', active: 'Yeni müşteriler girebilir. Yalnızca örnek: hiçbir şey çalışmaz.' },
    approve: 'Onayla',
    activate: 'Yayına al',
  },
  week: {
    title: 'Deniz için günleri ilerletin.',
    text: 'Deniz bu yolculuktaki örnek müşteri. Siparişi erken, geç verin veya hiç vermeyin.',
    agreedLabel: 'Deniz’in izin verdiği kanallar',
    agreed: { email: 'Yalnızca e-posta', both: 'E-posta ve WhatsApp' },
    actLabel: 'Sırada ne olsun',
    nextDay: 'Sonraki gün',
    orderButton: 'Deniz sipariş verir',
    reset: '0. güne dönün',
    daysLabel: '0’dan 7’ye günler',
    day: '{day}. gün',
    waiting: 'yolculuk bekliyor',
    over: 'yolculuk bitti',
    secondWhatsapp: 'İkinci mesaj WhatsApp’tan',
    secondEmail: 'İkinci mesaj e-postayla',
    end: 'Son adıma gelindi, yolculuk biter',
    order: 'Deniz sipariş verir',
    stopped: 'Sipariş yolculuğu bitirir, ikinci mesaj gönderilmez',
  },
  results: {
    title: 'Mesajlar bir şeyi değiştirdi mi?',
    text: 'Her on müşteriden biri ayrıldı ve mesaj almadı. İki grubu, yolculuğa girdikten 72 saat sonra karşılaştırın.',
    sizeLabel: 'Örnekteki müşteri sayısı',
    sample: 'Örnek sayılardır, gerçek bir yolculuğun sonucu değildir.',
    groups: { journey: 'Yolculuk', holdout: 'Ayrılan grup, mesaj yok' },
    ordered: '{customers} kişiden {ordered} sipariş',
    clear: 'Belirgin bir fark var',
    unclear: 'Henüz belirgin bir fark yok',
    interval: '{difference} puan; %95 güvenle {low} ile {high} arasında.',
  },
  pictures: { segment: '90 gündür sipariş yok', date: 'Bir tarihten 7 gün önce', canGet: 'WhatsApp alabilir mi?', holdout: 'Ayrılan grup' },
};

export const journeyCopy = { en: { page: enPage, demo: enDemo }, tr: { page: trPage, demo: trDemo } };
export type JourneyDemoCopy = typeof enDemo;
