import type { ProductPageContent } from './ProductPage';
import { sharedCopy } from './sharedCopy';

export const pushSteps = ['ask', 'compose', 'results'] as const;
export type PushStep = typeof pushSteps[number];

const en = sharedCopy.en;
const tr = sharedCopy.tr;

const enPage: ProductPageContent = {
  title: 'Web Push | Messign',
  hero: {
    kicker: 'Messign Engage · Web Push',
    headline: 'News from your store, after the tab is closed.',
    lede: 'Visitors who say yes can get a browser notification from your site. You choose who receives it, when, and which page it opens.',
    notice: 'A simulation with sample data. This page never asks for notification permission and sends nothing.',
    demo: en.demo,
    access: en.access,
  },
  experience: {
    title: 'Follow one notification, from yes to click.',
    text: 'A notification for Auréa Skin, a fictional skincare brand, in three steps. Press the buttons as the visitor would.',
    example: 'Simulated example',
  },
  capabilities: {
    title: 'What you work with.',
    groups: [
      {
        id: 'ask', owner: 'Messign Engage', title: 'Permission',
        items: [
          'A visitor subscribes from a button on your site.',
          'Messign’s script never asks on its own.',
          'Your website’s marketing consent is checked again before sending.',
          'A visitor can unsubscribe.',
        ],
      },
      {
        id: 'compose', owner: 'Messign Engage', title: 'The notification',
        items: [
          'Write a title and a message, with an icon and an image.',
          'Add up to two buttons.',
          'Open a page on your own site.',
          'Send a test to your own browser first.',
        ],
      },
      {
        id: 'audience', owner: 'Messign Engage', title: 'Audience and timing',
        items: [
          'Send to all subscribers, new visitors or returning ones.',
          'Choose by pages viewed or events done, or not done.',
          'Send now or schedule it.',
          'Pause, resume or cancel a campaign.',
        ],
      },
      {
        id: 'results', owner: 'Messign Engage', title: 'Results',
        items: [
          'See what is queued, accepted or failed.',
          'Count clicks, including which button was used.',
          'Accepted means the browser’s push service took it.',
          'Each campaign keeps its own counts.',
        ],
      },
    ],
  },
  useCases: {
    title: 'Where a team might use it.',
    items: [
      { title: 'Announce a new collection', text: 'Schedule one notification for everyone who subscribed.', flow: ['New collection', 'All subscribers', 'Scheduled notification'] },
      { title: 'Share news about a viewed product', text: 'Choose visitors who looked at a page and point them back to it.', flow: ['Viewed a page', 'Audience rule', 'One notification'] },
      { title: 'Follow up an unfinished cart', text: 'Choose those who added to the cart and have no order event.', flow: ['Added to cart', 'No order event', 'One notification'] },
    ],
  },
  faq: {
    title: en.faqTitle,
    items: [
      { question: 'What do we add to our site?', answer: 'The Messign website script, a small service worker file at the root of your site, and your own button for subscribing. Your domain is verified first.' },
      { question: 'Are visitors asked as soon as they arrive?', answer: 'Messign does not ask by itself. The browser’s question appears only when your page starts it, from the button you place.' },
      { question: 'Does it work on iPhone?', answer: 'On iPhone and iPad, a site can send notifications only after the visitor adds it to the Home Screen, on iOS 16.4 or later.' },
      {
        question: 'Where do the events for an audience come from?', answer: 'From the website script, which records page views and the events your site reports, subject to the visitor’s consent.',
        link: { route: 'developers', label: 'Read the developer pages' },
      },
      en.accessQuestion,
    ],
  },
  related: { title: en.relatedTitle, items: [en.related.email, en.related.whatsapp, en.related.developers] },
  close: en.close,
};

const trPage: ProductPageContent = {
  title: 'Web Push Bildirimleri | Messign',
  hero: {
    kicker: 'Messign Engage · Web Push',
    headline: 'Sekme kapandıktan sonra da mağazanızdan haber.',
    lede: 'Evet diyen ziyaretçiler sitenizden tarayıcı bildirimi alabilir. Kimin alacağını, ne zaman geleceğini ve hangi sayfayı açacağını siz seçersiniz.',
    notice: 'Örnek verilerle hazırlanmış bir simülasyondur. Bu sayfa bildirim izni istemez ve hiçbir şey göndermez.',
    demo: tr.demo,
    access: tr.access,
  },
  experience: {
    title: 'Tek bir bildirimi izinden tıklamaya izleyin.',
    text: 'Kurgusal cilt bakım markası Auréa Skin için bir bildirim, üç adımda. Düğmelere ziyaretçi gibi basın.',
    example: 'Simülasyon örneği',
  },
  capabilities: {
    title: 'Neyle çalışırsınız.',
    groups: [
      {
        id: 'ask', owner: 'Messign Engage', title: 'İzin',
        items: [
          'Ziyaretçi sitenizdeki bir düğmeyle abone olur.',
          'Messign’in kodu kendiliğinden izin istemez.',
          'Sitenizdeki pazarlama izni gönderimden önce yeniden kontrol edilir.',
          'Ziyaretçi abonelikten çıkabilir.',
        ],
      },
      {
        id: 'compose', owner: 'Messign Engage', title: 'Bildirim',
        items: [
          'Simge ve görselle birlikte bir başlık ve mesaj yazın.',
          'En fazla iki düğme ekleyin.',
          'Kendi sitenizdeki bir sayfayı açın.',
          'Önce kendi tarayıcınıza deneme bildirimi gönderin.',
        ],
      },
      {
        id: 'audience', owner: 'Messign Engage', title: 'Kitle ve zamanlama',
        items: [
          'Tüm abonelere, yeni veya geri dönen ziyaretçilere gönderin.',
          'Görüntülenen sayfalara veya yapılan ya da yapılmayan olaylara göre seçin.',
          'Hemen gönderin veya zamanlayın.',
          'Kampanyayı duraklatın, sürdürün veya iptal edin.',
        ],
      },
      {
        id: 'results', owner: 'Messign Engage', title: 'Sonuçlar',
        items: [
          'Sırada bekleyeni, kabul edileni ve başarısız olanı görün.',
          'Tıklamaları, hangi düğmenin kullanıldığıyla sayın.',
          'Kabul edildi, tarayıcının bildirim servisinin aldığı anlamına gelir.',
          'Her kampanya kendi sayılarını tutar.',
        ],
      },
    ],
  },
  useCases: {
    title: 'Bir ekip nerede kullanabilir.',
    items: [
      { title: 'Yeni koleksiyonu duyurun', text: 'Abone olan herkes için tek bir bildirim zamanlayın.', flow: ['Yeni koleksiyon', 'Tüm aboneler', 'Zamanlanmış bildirim'] },
      { title: 'Bakılan ürün için haber verin', text: 'Bir sayfaya bakan ziyaretçileri seçin ve onları o sayfaya yönlendirin.', flow: ['Sayfa görüntüleme', 'Kitle kuralı', 'Tek bildirim'] },
      { title: 'Yarım kalan sepeti hatırlatın', text: 'Sepete ekleyip sipariş olayı olmayanları seçin.', flow: ['Sepete ekleme', 'Sipariş olayı yok', 'Tek bildirim'] },
    ],
  },
  faq: {
    title: tr.faqTitle,
    items: [
      { question: 'Sitemize ne eklememiz gerekir?', answer: 'Messign web sitesi kodu, sitenizin kök dizinine küçük bir service worker dosyası ve abone olmak için kendi düğmeniz. Önce alan adınız doğrulanır.' },
      { question: 'Ziyaretçiye gelir gelmez izin sorulur mu?', answer: 'Messign kendiliğinden sormaz. Tarayıcının sorusu yalnızca sayfanız, koyduğunuz düğmeyle başlattığında görünür.' },
      { question: 'iPhone’da çalışır mı?', answer: 'iPhone ve iPad’de bir site ancak ziyaretçi onu Ana Ekrana ekledikten sonra, iOS 16.4 veya üzerinde bildirim gönderebilir.' },
      {
        question: 'Kitle için olaylar nereden gelir?', answer: 'Sayfa görüntülemelerini ve sitenizin bildirdiği olayları, ziyaretçinin iznine bağlı olarak web sitesi kodu kaydeder.',
        link: { route: 'developers', label: 'Geliştirici sayfalarını okuyun' },
      },
      tr.accessQuestion,
    ],
  },
  related: { title: tr.relatedTitle, items: [tr.related.email, tr.related.whatsapp, tr.related.developers] },
  close: tr.close,
};

const enDemo = {
  visualLabel: 'Illustration: a visitor subscribes on the store, a browser notification arrives, and a click opens the product page.',
  flow: { start: 'Your site · the visitor says yes', startText: 'Subscribed from a button on the product page', end: 'A click', endText: 'Opens the product page on your store' },
  stepsLabel: 'Steps of the example',
  steps: { ask: 'Opt in', compose: 'Notification', results: 'Results' } satisfies Record<PushStep, string>,
  owners: { ask: 'Your site · Messign Engage', compose: 'Messign Engage · campaign', results: 'Messign Engage · results' } satisfies Record<PushStep, string>,
  next: { ask: 'Next: the notification', compose: 'See the example results', results: 'Start again' } satisfies Record<PushStep, string>,
  brand: 'Auréa Skin',
  site: 'aurea.example',
  page: 'aurea.example/night',
  product: 'Lavender Night Cream',
  imageAlt: 'A jar of lavender night cream',
  ask: {
    title: 'Ask when the visitor asks.',
    text: 'Your site shows its own button. The browser asks only after the visitor presses it.',
    reset: 'Start over',
    screenLabel: 'Simulated browser window',
    button: 'Notify me about new arrivals',
    simulated: 'Simulated prompt',
    question: 'aurea.example wants to send you notifications',
    block: 'Block',
    allow: 'Allow',
    allowed: 'Subscribed. This browser can now get notifications from aurea.example.',
    blocked: 'Blocked. Nothing will be sent to this browser.',
  },
  compose: {
    title: 'Write it, then choose who gets it.',
    titleLabel: 'Title',
    titleText: 'Your evening ritual is here',
    bodyLabel: 'Message',
    bodyText: 'Lavender Night Cream, for the last quiet step of the day.',
    button: 'See the cream',
    audienceLabel: 'Audience',
    audiences: ['All subscribers', 'Viewed the night cream'],
    whenLabel: 'When',
    times: ['Now', 'Tomorrow 10:00'],
    previewLabel: 'How it arrives',
    hint: 'Press the notification’s button.',
    empty: 'A notification needs a title.',
    opened: 'Opens {page}',
    summary: 'To: {audience} · When: {when}',
  },
  results: {
    title: 'Read what happened.',
    sample: 'Sample numbers, not the result of a real campaign.',
    total: '{count} subscriptions queued',
    accepted: 'Accepted, not clicked',
    clicked: 'Clicked',
    failed: 'Failed',
    footnote: 'Accepted means the browser’s push service took the notification, not that someone saw it.',
  },
  pictures: { button: 'Notify me', subscribed: 'Subscribed', all: 'All subscribers', viewed: 'Viewed a page', scheduled: 'Scheduled', accepted: 'Accepted', clicked: 'Clicked' },
};

const trDemo: typeof enDemo = {
  visualLabel: 'Temsili anlatım: ziyaretçi mağazada abone olur, tarayıcı bildirimi gelir ve tıklama ürün sayfasını açar.',
  flow: { start: 'Siteniz · ziyaretçi evet der', startText: 'Ürün sayfasındaki düğmeyle abone oldu', end: 'Tıklama', endText: 'Mağazanızdaki ürün sayfasını açar' },
  stepsLabel: 'Örneğin adımları',
  steps: { ask: 'İzin', compose: 'Bildirim', results: 'Sonuçlar' },
  owners: { ask: 'Siteniz · Messign Engage', compose: 'Messign Engage · kampanya', results: 'Messign Engage · sonuçlar' },
  next: { ask: 'Sıradaki: bildirim', compose: 'Örnek sonuçları görün', results: 'Baştan başlayın' },
  brand: 'Auréa Skin',
  site: 'aurea.example',
  page: 'aurea.example/gece',
  product: 'Lavantalı Gece Kremi',
  imageAlt: 'Lavantalı gece kremi kavanozu',
  ask: {
    title: 'İzni ziyaretçi isteyince sorun.',
    text: 'Siteniz kendi düğmesini gösterir. Tarayıcı ancak ziyaretçi düğmeye bastıktan sonra sorar.',
    reset: 'Baştan alın',
    screenLabel: 'Temsili tarayıcı penceresi',
    button: 'Yeni ürünleri haber ver',
    simulated: 'Temsili soru',
    question: 'aurea.example size bildirim göndermek istiyor',
    block: 'Engelle',
    allow: 'İzin ver',
    allowed: 'Abone olundu. Bu tarayıcı artık aurea.example bildirimlerini alabilir.',
    blocked: 'Engellendi. Bu tarayıcıya hiçbir şey gönderilmez.',
  },
  compose: {
    title: 'Yazın, sonra kimin alacağını seçin.',
    titleLabel: 'Başlık',
    titleText: 'Akşam ritüeliniz geldi',
    bodyLabel: 'Mesaj',
    bodyText: 'Lavantalı Gece Kremi, günün son sessiz adımı için.',
    button: 'Kremi inceleyin',
    audienceLabel: 'Kitle',
    audiences: ['Tüm aboneler', 'Gece kremine bakanlar'],
    whenLabel: 'Ne zaman',
    times: ['Hemen', 'Yarın 10.00'],
    previewLabel: 'Nasıl görünür',
    hint: 'Bildirimin düğmesine basın.',
    empty: 'Bildirim için bir başlık gerekir.',
    opened: '{page} açılır',
    summary: 'Alıcı: {audience} · Zaman: {when}',
  },
  results: {
    title: 'Ne olduğunu okuyun.',
    sample: 'Örnek sayılardır, gerçek bir kampanyanın sonucu değildir.',
    total: 'Sıraya alınan {count} abonelik',
    accepted: 'Kabul edildi, tıklanmadı',
    clicked: 'Tıklandı',
    failed: 'Başarısız',
    footnote: 'Kabul edildi, tarayıcının bildirim servisinin bildirimi aldığını gösterir; birinin gördüğünü değil.',
  },
  pictures: { button: 'Haber ver', subscribed: 'Abone', all: 'Tüm aboneler', viewed: 'Sayfa görüntüleme', scheduled: 'Zamanlandı', accepted: 'Kabul edilen', clicked: 'Tıklanan' },
};

export const pushCopy = { en: { page: enPage, demo: enDemo }, tr: { page: trPage, demo: trDemo } };
export type PushDemoCopy = typeof enDemo;
