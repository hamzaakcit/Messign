import type { Consent, PopupFormat, PopupPart, ShopPage } from './onSiteExample';
import type { ProductPageContent } from './ProductPage';
import { sharedCopy } from './sharedCopy';

export const onSiteSteps = ['consent', 'store', 'popup'] as const;
export type OnSiteStep = typeof onSiteSteps[number];

const en = sharedCopy.en;
const tr = sharedCopy.tr;

const enPage: ProductPageContent = {
  title: 'On-site Marketing | Messign',
  hero: {
    kicker: 'Messign Engage · On-site Marketing',
    headline: 'Understand the visit, once the visitor agrees.',
    lede: 'Ask for consent on your own store, see what visitors do there, and bring those who say yes back with a notification.',
    notice: 'A simulation with sample data. Your visit to this page is not used in it, and nothing you press is recorded.',
    demo: en.demo,
    access: en.access,
  },
  experience: {
    title: 'Be the visitor, and see what the team sees.',
    text: 'A visit to Auréa Skin, a fictional skincare store, in three steps. Say yes or no and watch what changes.',
    example: 'Simulated example',
  },
  capabilities: {
    title: 'What you work with.',
    groups: [
      {
        id: 'consent', owner: 'Messign Engage', title: 'Consent on your site',
        items: [
          'Show a consent bar in the position and colors you choose.',
          'Ask for analytics, personalization and marketing separately.',
          'Let visitors change their answer later.',
          'Publish a new policy version and visitors choose again.',
        ],
      },
      {
        id: 'events', owner: 'Messign Engage', title: 'What visitors do',
        items: [
          'Record page views and the events your store reports.',
          'Each event needs the visitor’s consent.',
          'Compare days with the period before.',
          'See visitors by a random identifier, not a name.',
        ],
      },
      {
        id: 'popups', owner: 'Messign Engage', title: 'Pop-ups',
        items: [
          'Start from a template or one of nine formats.',
          'Add parts such as an image, a coupon or a consent box, and preview by screen size.',
          'Publish now or on a date, and pause when you like.',
          'Choose when it appears, to whom and how often.',
          'Split visitors between versions and compare the results.',
        ],
      },
      {
        id: 'return', owner: 'Messign Engage', title: 'A way back',
        items: [
          'Offer notifications from a button on your site.',
          'Choose who gets one by the pages they viewed.',
          'Send now or schedule it.',
          'Count the clicks.',
        ],
      },
    ],
  },
  useCases: {
    title: 'Where a team might use it.',
    items: [
      { title: 'Learn which products get attention', text: 'Report product views and carts, then compare this week with the last one.', flow: ['Consent', 'Store events', 'Daily chart'] },
      { title: 'Bring a visitor back', text: 'Send a notification to subscribers who looked at a page.', flow: ['Viewed a page', 'Subscribed', 'One notification'] },
      { title: 'Show a welcome offer', text: 'Lay out a pop-up, look at it at phone width, then publish it on your store.', flow: ['Layout', 'Preview', 'Published'] },
    ],
  },
  faq: {
    title: en.faqTitle,
    items: [
      {
        question: 'What do we add to our site?', answer: 'The Messign website script, and short calls for the consent bar and the events you want to report. Your domain is verified first.',
        link: { route: 'developers', label: 'Read the developer pages' },
      },
      { question: 'Which languages does the consent bar speak?', answer: 'The policy text is yours, in any language. The bar’s own buttons and category names come in English or Turkish.' },
      { question: 'Can we publish a pop-up from Messign?', answer: 'Yes. A new website starts in test mode, where only your test browsers see pop-ups. Once you take it live, visitors see them too. You choose when a pop-up appears, to whom and how often.' },
      { question: 'Do you offer spin to win, product recommendations, AI search or social proof?', answer: 'Not today, so this page does not show them.' },
      { question: 'Is a website visitor linked to a customer record?', answer: 'No. Visitors are kept under a random identifier, separate from your customer records.' },
      { question: 'Does website consent cover email or WhatsApp?', answer: 'No. Website marketing consent is for that browser only. Email and WhatsApp consent are recorded separately for each customer.' },
      en.accessQuestion,
    ],
  },
  related: { title: en.relatedTitle, items: [en.related.webPush, en.related.intelligence, en.related.journeys] },
  close: en.close,
};

const trPage: ProductPageContent = {
  title: 'Site İçi Pazarlama | Messign',
  hero: {
    kicker: 'Messign Engage · Site İçi Pazarlama',
    headline: 'Ziyaretçi izin verince ziyareti anlayın.',
    lede: 'Kendi mağazanızda izin isteyin, ziyaretçilerin orada ne yaptığını görün ve evet diyenleri bir bildirimle geri çağırın.',
    notice: 'Örnek verilerle hazırlanmış bir simülasyondur. Bu sayfaya yaptığınız ziyaret örnekte kullanılmaz, bastığınız düğmeler kaydedilmez.',
    demo: tr.demo,
    access: tr.access,
  },
  experience: {
    title: 'Ziyaretçi olun, ekibin ne gördüğüne bakın.',
    text: 'Kurgusal cilt bakım mağazası Auréa Skin’e bir ziyaret, üç adımda. Evet veya hayır deyin ve neyin değiştiğini izleyin.',
    example: 'Simülasyon örneği',
  },
  capabilities: {
    title: 'Neyle çalışırsınız.',
    groups: [
      {
        id: 'consent', owner: 'Messign Engage', title: 'Sitenizde izin',
        items: [
          'Seçtiğiniz konum ve renklerde bir izin çubuğu gösterin.',
          'Analiz, kişiselleştirme ve pazarlama için ayrı ayrı sorun.',
          'Ziyaretçi yanıtını sonradan değiştirebilsin.',
          'Yeni bir politika sürümü yayımlayın, ziyaretçiler yeniden seçsin.',
        ],
      },
      {
        id: 'events', owner: 'Messign Engage', title: 'Ziyaretçiler ne yapıyor',
        items: [
          'Sayfa görüntülemelerini ve mağazanızın bildirdiği olayları kaydedin.',
          'Her olay için ziyaretçinin izni gerekir.',
          'Günleri önceki dönemle karşılaştırın.',
          'Ziyaretçileri adla değil, rastgele bir kimlikle görün.',
        ],
      },
      {
        id: 'popups', owner: 'Messign Engage', title: 'Pop-up’lar',
        items: [
          'Bir şablonla veya dokuz biçimden biriyle başlayın.',
          'Görsel, kupon veya izin kutusu gibi parçalar ekleyin, ekran boyutuna göre önizleyin.',
          'Hemen veya bir tarihte yayımlayın, istediğinizde duraklatın.',
          'Ne zaman, kime ve ne sıklıkta gösterileceğini seçin.',
          'Ziyaretçileri sürümler arasında bölün ve sonuçları karşılaştırın.',
        ],
      },
      {
        id: 'return', owner: 'Messign Engage', title: 'Geri dönüş yolu',
        items: [
          'Sitenizdeki bir düğmeyle bildirim önerin.',
          'Kimin alacağını baktıkları sayfalara göre seçin.',
          'Hemen gönderin veya zamanlayın.',
          'Tıklamaları sayın.',
        ],
      },
    ],
  },
  useCases: {
    title: 'Bir ekip nerede kullanabilir.',
    items: [
      { title: 'Hangi ürünler ilgi görüyor, öğrenin', text: 'Ürün görüntülemelerini ve sepetleri bildirin, bu haftayı geçen haftayla karşılaştırın.', flow: ['İzin', 'Mağaza olayları', 'Günlük grafik'] },
      { title: 'Ziyaretçiyi geri çağırın', text: 'Bir sayfaya bakan abonelere bildirim gönderin.', flow: ['Sayfa görüntüleme', 'Abonelik', 'Tek bildirim'] },
      { title: 'Hoş geldin teklifi gösterin', text: 'Bir pop-up tasarlayın, telefon genişliğinde bakın, sonra mağazanızda yayımlayın.', flow: ['Tasarım', 'Önizleme', 'Yayında'] },
    ],
  },
  faq: {
    title: tr.faqTitle,
    items: [
      {
        question: 'Sitemize ne eklememiz gerekir?', answer: 'Messign web sitesi kodu ile izin çubuğu ve bildirmek istediğiniz olaylar için kısa çağrılar. Önce alan adınız doğrulanır.',
        link: { route: 'developers', label: 'Geliştirici sayfalarını okuyun' },
      },
      { question: 'İzin çubuğu hangi dillerde?', answer: 'Politika metnini siz, istediğiniz dilde yazarsınız. Çubuğun kendi düğmeleri ve kategori adları Türkçe veya İngilizce olabilir.' },
      { question: 'Messign’den pop-up yayımlayabilir miyiz?', answer: 'Evet. Yeni bir site test modunda başlar; pop-up’ları yalnızca test tarayıcılarınız görür. Siteyi canlıya aldığınızda ziyaretçiler de görür. Pop-up’ın ne zaman, kime ve ne sıklıkta gösterileceğini siz seçersiniz.' },
      { question: 'Çevir ve kazan, ürün önerisi, yapay zekâ ile arama veya sosyal kanıt sunuyor musunuz?', answer: 'Bugün hayır, bu yüzden bu sayfada göstermiyoruz.' },
      { question: 'Site ziyaretçisi bir müşteri kaydına bağlanır mı?', answer: 'Hayır. Ziyaretçiler rastgele bir kimlikle, müşteri kayıtlarınızdan ayrı tutulur.' },
      { question: 'Site izni e-posta veya WhatsApp’ı kapsar mı?', answer: 'Hayır. Sitedeki pazarlama izni yalnızca o tarayıcı içindir. E-posta ve WhatsApp izinleri her müşteri için ayrıca kaydedilir.' },
      tr.accessQuestion,
    ],
  },
  related: { title: tr.relatedTitle, items: [tr.related.webPush, tr.related.intelligence, tr.related.journeys] },
  close: tr.close,
};

const enDemo = {
  visualLabel: 'Illustration: a visitor arrives at the store, is asked for consent, and after a yes the store records a page view.',
  flow: { start: 'Your store · a visitor arrives', startText: 'Nothing is recorded yet', end: 'After a yes', endText: 'Page views and store events are recorded' },
  stepsLabel: 'Steps of the example',
  steps: { consent: 'Consent', store: 'The visit', popup: 'Pop-up draft' } satisfies Record<OnSiteStep, string>,
  owners: { consent: 'Your site · Messign Engage', store: 'Your site · Messign Engage', popup: 'Messign Engage · pop-up editor' } satisfies Record<OnSiteStep, string>,
  next: { consent: 'Next: the visit', store: 'Next: a pop-up draft', popup: 'Start again' } satisfies Record<OnSiteStep, string>,
  windowLabel: 'Simulated store page',
  brand: 'Auréa Skin',
  site: 'aurea.example',
  product: 'Lavender Night Cream',
  imageAlt: 'A jar of lavender night cream',
  consent: {
    title: 'Ask first.',
    text: 'The bar appears on your store. Choose how it looks, then answer it as the visitor.',
    placeLabel: 'Position',
    places: { bottom: 'Bottom', top: 'Top' },
    lookLabel: 'Look',
    looks: { light: 'Light', dark: 'Dark' },
    question: 'May we measure how you use our store?',
    reject: 'Reject non-essential',
    accept: 'Accept all',
    change: 'Change my answer',
    saved: { all: 'Saved. This visit can be measured.', essential: 'Saved. This visit is not measured.' } satisfies Record<Exclude<Consent, 'none'>, string>,
  },
  store: {
    title: 'Shop, and see what is recorded.',
    text: 'Press the button in the store. The list shows what Messign would keep, with the names this store gave its events.',
    answerLabel: 'The visitor’s answer',
    answers: { all: 'Accepted all', essential: 'Rejected or not answered' },
    reset: 'New visit',
    viewLabel: 'View',
    views: { store: 'Customer view', log: 'Messign view' },
    actions: { home: 'View the cream', product: 'Add to cart', cart: 'Place the order' } satisfies Record<Exclude<ShopPage, 'ordered'>, string>,
    done: 'Sample order placed. Nothing was bought.',
    logTitle: 'Events of this visit',
    recorded: 'Recorded',
    dropped: 'Not recorded',
    logNote: 'Without the visitor’s consent the event is not kept.',
  },
  popup: {
    title: 'Lay out a pop-up.',
    text: 'Choose a format, its parts and the heading. Here it stays a draft: this example publishes nothing.',
    formatLabel: 'Format',
    formats: { modal: 'Centered modal', slide: 'Slide-in', bar: 'Top bar' } satisfies Record<PopupFormat, string>,
    partsLabel: 'Parts',
    parts: { image: 'Image', coupon: 'Coupon code', consent: 'Consent box' } satisfies Record<PopupPart, string>,
    name: 'Welcome offer',
    draft: 'Draft',
    previewLabel: 'Pop-up draft',
    headlineLabel: 'Heading',
    headline: 'A calmer evening starts here.',
    body: 'A welcome gift for your first night cream.',
    agree: 'I agree to receive marketing on this website.',
    button: 'See the cream',
    note: 'Sample wording and a sample code.',
  },
  pictures: { analytics: 'Analytics', marketing: 'Website marketing', recorded: 'With consent', push: 'Notify me', subscribed: 'Subscribed' },
};

const trDemo: typeof enDemo = {
  visualLabel: 'Temsili anlatım: ziyaretçi mağazaya gelir, izni sorulur ve evet dedikten sonra sayfa görüntülemesi kaydedilir.',
  flow: { start: 'Mağazanız · ziyaretçi gelir', startText: 'Henüz hiçbir şey kaydedilmez', end: 'Evet dedikten sonra', endText: 'Sayfa görüntülemeleri ve mağaza olayları kaydedilir' },
  stepsLabel: 'Örneğin adımları',
  steps: { consent: 'İzin', store: 'Ziyaret', popup: 'Pop-up taslağı' },
  owners: { consent: 'Siteniz · Messign Engage', store: 'Siteniz · Messign Engage', popup: 'Messign Engage · pop-up düzenleyici' },
  next: { consent: 'Sıradaki: ziyaret', store: 'Sıradaki: pop-up taslağı', popup: 'Baştan başlayın' },
  windowLabel: 'Temsili mağaza sayfası',
  brand: 'Auréa Skin',
  site: 'aurea.example',
  product: 'Lavantalı Gece Kremi',
  imageAlt: 'Lavantalı gece kremi kavanozu',
  consent: {
    title: 'Önce sorun.',
    text: 'Çubuk mağazanızda görünür. Görünümünü seçin, sonra ziyaretçi gibi yanıtlayın.',
    placeLabel: 'Konum',
    places: { bottom: 'Altta', top: 'Üstte' },
    lookLabel: 'Görünüm',
    looks: { light: 'Açık', dark: 'Koyu' },
    question: 'Mağazamızı nasıl kullandığınızı ölçebilir miyiz?',
    reject: 'Zorunlu olmayanları reddet',
    accept: 'Tümünü kabul et',
    change: 'Yanıtımı değiştir',
    saved: { all: 'Kaydedildi. Bu ziyaret ölçülebilir.', essential: 'Kaydedildi. Bu ziyaret ölçülmez.' },
  },
  store: {
    title: 'Alışveriş yapın, neyin kaydedildiğini görün.',
    text: 'Mağazadaki düğmeye basın. Liste, Messign’in neyi saklayacağını bu mağazanın olaylara verdiği adlarla gösterir.',
    answerLabel: 'Ziyaretçinin yanıtı',
    answers: { all: 'Tümünü kabul etti', essential: 'Reddetti veya yanıtlamadı' },
    reset: 'Yeni ziyaret',
    viewLabel: 'Görünüm',
    views: { store: 'Müşteri görünümü', log: 'Messign görünümü' },
    actions: { home: 'Kremi inceleyin', product: 'Sepete ekleyin', cart: 'Siparişi verin' },
    done: 'Örnek sipariş verildi. Hiçbir şey satın alınmadı.',
    logTitle: 'Bu ziyaretin olayları',
    recorded: 'Kaydedildi',
    dropped: 'Kaydedilmedi',
    logNote: 'Ziyaretçinin izni yoksa olay saklanmaz.',
  },
  popup: {
    title: 'Bir pop-up yerleştirin.',
    text: 'Biçimini, parçalarını ve başlığını seçin. Burada taslak olarak kalır: bu örnek hiçbir şey yayımlamaz.',
    formatLabel: 'Biçim',
    formats: { modal: 'Ortada pencere', slide: 'Kenardan gelen', bar: 'Üst çubuk' },
    partsLabel: 'Parçalar',
    parts: { image: 'Görsel', coupon: 'Kupon kodu', consent: 'İzin kutusu' },
    name: 'Hoş geldin teklifi',
    draft: 'Taslak',
    previewLabel: 'Pop-up taslağı',
    headlineLabel: 'Başlık',
    headline: 'Daha sakin bir akşam burada başlar.',
    body: 'İlk gece kreminize bir hoş geldin hediyesi.',
    agree: 'Bu sitede pazarlama içeriği görmeyi kabul ediyorum.',
    button: 'Kremi inceleyin',
    note: 'Örnek metin ve örnek kod.',
  },
  pictures: { analytics: 'Analiz', marketing: 'Site pazarlaması', recorded: 'İzinle', push: 'Haber ver', subscribed: 'Abone' },
};

export const onSiteCopy = { en: { page: enPage, demo: enDemo }, tr: { page: trPage, demo: trDemo } };
export type OnSiteDemoCopy = typeof enDemo;
