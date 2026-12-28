import type { ProductPageContent } from './ProductPage';

export const emailSteps = ['write', 'personalize', 'deliver', 'results'] as const;
export type EmailStep = typeof emailSteps[number];
export const emailVersions = ['first', 'shorter', 'warmer', 'button'] as const;
export type EmailVersion = typeof emailVersions[number];
export type EmailOutcomeKey = 'send' | 'suppressed' | 'capped' | 'quiet' | 'missing';

/** Lucy writes the content; Messign Engage runs the campaign. Each step says which. */
export const stepOwner: Record<EmailStep, 'lucy' | 'engage'> = {
  write: 'lucy', personalize: 'engage', deliver: 'engage', results: 'engage',
};

const enPage: ProductPageContent = {
  title: 'Email Marketing | Messign',
  hero: {
    kicker: 'Messign Engage · Email Marketing',
    headline: 'From one idea to the right inbox.',
    lede: 'Draft an email with Lucy, fill it with each customer’s own details, and send it to a segment that agreed to hear from you.',
    notice: 'An illustration with sample data. Nothing on this page is generated or sent.',
    demo: 'Walk through the example',
    access: 'How to get access',
  },
  experience: {
    title: 'Follow one email, start to finish.',
    text: 'One email for Auréa Skin, a fictional skincare brand, in four steps. Change things as you go.',
    example: 'Illustrative example',
  },
  capabilities: {
    title: 'What you work with.',
    groups: [
      {
        id: 'write', owner: 'Lucy Studio', title: 'Write with Lucy',
        items: [
          'Draft an email from a description, in English or Turkish.',
          'Ask for a change to the whole email or to one section.',
          'Go back to an earlier version.',
          'Look at desktop and mobile widths.',
        ],
      },
      {
        id: 'templates', owner: 'Messign Engage', title: 'Templates',
        items: [
          'Keep HTML templates with their subject lines.',
          'Paste HTML from your own editor.',
          'Fill in profile and event values, with fallback text.',
          'A new version never changes a message already sent.',
        ],
      },
      {
        id: 'campaigns', owner: 'Messign Engage', title: 'Campaigns and journeys',
        items: [
          'Send one email to a segment.',
          'Build segments from customer details, order history and consent.',
          'Hold part of the audience back to compare.',
          'Use the same templates in journeys, approved before they start.',
        ],
      },
      {
        id: 'checks', owner: 'Messign Engage', title: 'Checks and results',
        items: [
          'Email consent and suppressed addresses are checked before sending.',
          'Quiet hours and frequency limits apply to marketing email.',
          'See what was sent, blocked, failed or bounced.',
          'A blocked message shows why.',
        ],
      },
    ],
  },
  useCases: {
    title: 'Where a team might use it.',
    items: [
      { title: 'Announce something new', text: 'Tell the people who agreed to marketing email about a new product or collection.', flow: ['New collection', 'Segment with email consent', 'One campaign'] },
      { title: 'Remind someone about a cart', text: 'Start from a cart event and use the same template for each person who follows that path.', flow: ['Cart event', 'Journey', 'Reminder email'] },
      { title: 'Write to past buyers', text: 'Choose customers by their order history and send them one message.', flow: ['Order history', 'Segment', 'One campaign'] },
    ],
  },
  faq: {
    title: 'Questions and technical details',
    items: [
      { question: 'Do I need to write HTML?', answer: 'No. Describe the email to Lucy and ask for changes in plain words. If you already have HTML, paste it into a template.' },
      { question: 'What can fill a personalized line?', answer: 'Values from the customer profile, or from the event that started a journey. Each one can carry fallback text for when the value is missing.' },
      { question: 'Who receives a marketing email?', answer: 'People in the chosen segment who have email consent on record. Suppressed addresses are skipped, and each marketing email needs an unsubscribe link.' },
      {
        question: 'Can our own systems send customer data in?', answer: 'Customer profiles and events can be sent to Messign through its API.',
        link: { route: 'developers', label: 'Read the developer pages' },
      },
      {
        question: 'How do we get access?', answer: 'Accounts are set up by the Messign team. Existing customers sign in with the account they already have.',
        link: { route: 'contact', label: 'Access to Messign' },
      },
    ],
  },
  related: {
    title: 'Works together with',
    items: [
      { route: 'lucy', title: 'Lucy Studio', text: 'Content creation: the same campaign as email, social and message formats.', link: 'Explore Lucy Studio' },
      { route: 'engage', title: 'Messign Engage', text: 'Customer engagement: profiles, consent, segments and journeys.', link: 'Explore Messign Engage' },
      { route: 'developers', title: 'Developers', text: 'Send profiles and events from your store or application.', link: 'View the developer pages' },
    ],
  },
  close: {
    title: 'Try the idea in another format.',
    text: 'The Experience Center has prepared examples for email, social posts, pop-ups and more.',
    experience: 'Try a prepared example',
    access: 'How to get access',
    signIn: 'Sign in to your workspace',
  },
};

const trPage: ProductPageContent = {
  title: 'E-posta Pazarlaması | Messign',
  hero: {
    kicker: 'Messign Engage · E-posta Pazarlaması',
    headline: 'Bir fikirden doğru gelen kutusuna.',
    lede: 'Lucy ile e-postanızı taslak hâline getirin, her müşterinin kendi bilgisiyle doldurun ve sizden haber almayı kabul eden segmente gönderin.',
    notice: 'Örnek verilerle hazırlanmış temsili bir anlatımdır. Bu sayfada hiçbir şey üretilmez veya gönderilmez.',
    demo: 'Örneği adım adım inceleyin',
    access: 'Erişim nasıl sağlanır',
  },
  experience: {
    title: 'Tek bir e-postayı baştan sona izleyin.',
    text: 'Kurgusal cilt bakım markası Auréa Skin için hazırlanan bir e-posta, dört adımda. İlerlerken değişiklik yapın.',
    example: 'Temsili örnek',
  },
  capabilities: {
    title: 'Neyle çalışırsınız.',
    groups: [
      {
        id: 'write', owner: 'Lucy Studio', title: 'Lucy ile yazın',
        items: [
          'Bir açıklamadan Türkçe veya İngilizce e-posta taslağı oluşturun.',
          'E-postanın tamamı veya tek bir bölümü için değişiklik isteyin.',
          'Önceki bir sürüme dönün.',
          'Masaüstü ve mobil genişlikte bakın.',
        ],
      },
      {
        id: 'templates', owner: 'Messign Engage', title: 'Şablonlar',
        items: [
          'HTML şablonlarını konu satırlarıyla birlikte saklayın.',
          'Kendi düzenleyicinizden aldığınız HTML’i yapıştırın.',
          'Profil ve olay değerlerini, yedek metinle doldurun.',
          'Yeni sürüm, daha önce gönderilmiş mesajı değiştirmez.',
        ],
      },
      {
        id: 'campaigns', owner: 'Messign Engage', title: 'Kampanyalar ve yolculuklar',
        items: [
          'Bir segmente tek bir e-posta gönderin.',
          'Müşteri bilgisi, sipariş geçmişi ve izinlerle segment oluşturun.',
          'Karşılaştırma için kitlenin bir bölümünü dışarıda bırakın.',
          'Aynı şablonları, başlamadan önce onaylanan yolculuklarda kullanın.',
        ],
      },
      {
        id: 'checks', owner: 'Messign Engage', title: 'Kontroller ve sonuçlar',
        items: [
          'Gönderimden önce e-posta izni ve engelli adresler kontrol edilir.',
          'Pazarlama e-postalarında sessiz saatler ve sıklık sınırı uygulanır.',
          'Neyin gönderildiğini, engellendiğini, başarısız olduğunu veya geri döndüğünü görün.',
          'Engellenen mesajın nedeni görünür.',
        ],
      },
    ],
  },
  useCases: {
    title: 'Bir ekip nerede kullanabilir.',
    items: [
      { title: 'Yeniliği duyurun', text: 'Yeni ürün veya koleksiyonu, pazarlama e-postasına izin veren kişilere anlatın.', flow: ['Yeni koleksiyon', 'E-posta izni olan segment', 'Tek kampanya'] },
      { title: 'Sepeti hatırlatın', text: 'Bir sepet olayından başlayın ve bu yolu izleyen herkes için aynı şablonu kullanın.', flow: ['Sepet olayı', 'Yolculuk', 'Hatırlatma e-postası'] },
      { title: 'Daha önce alışveriş edenlere yazın', text: 'Müşterileri sipariş geçmişine göre seçin ve onlara tek bir mesaj gönderin.', flow: ['Sipariş geçmişi', 'Segment', 'Tek kampanya'] },
    ],
  },
  faq: {
    title: 'Sorular ve teknik ayrıntılar',
    items: [
      { question: 'HTML yazmam gerekiyor mu?', answer: 'Hayır. E-postayı Lucy’ye anlatın ve değişiklikleri kendi sözlerinizle isteyin. Elinizde HTML varsa şablona yapıştırabilirsiniz.' },
      { question: 'Kişiselleştirilen satırı ne doldurur?', answer: 'Müşteri profilindeki veya yolculuğu başlatan olaydaki değerler. Her biri, değer eksik olduğunda kullanılacak bir yedek metin taşıyabilir.' },
      { question: 'Pazarlama e-postasını kim alır?', answer: 'Seçilen segmentte e-posta izni kayıtlı olan kişiler. Engelli adresler atlanır ve her pazarlama e-postasında abonelikten çıkma bağlantısı gerekir.' },
      {
        question: 'Kendi sistemlerimiz müşteri verisi gönderebilir mi?', answer: 'Müşteri profilleri ve olaylar Messign’e API üzerinden gönderilebilir.',
        link: { route: 'developers', label: 'Geliştirici sayfalarını okuyun' },
      },
      {
        question: 'Erişim nasıl sağlanır?', answer: 'Hesapları Messign ekibi açar. Mevcut müşteriler kendi hesaplarıyla giriş yapar.',
        link: { route: 'contact', label: 'Messign erişimi' },
      },
    ],
  },
  related: {
    title: 'Birlikte çalışır',
    items: [
      { route: 'lucy', title: 'Lucy Studio', text: 'İçerik üretimi: aynı kampanya e-posta, sosyal medya ve mesaj biçimlerinde.', link: 'Lucy Studio’yu inceleyin' },
      { route: 'engage', title: 'Messign Engage', text: 'Müşteri etkileşimi: profiller, izinler, segmentler ve yolculuklar.', link: 'Messign Engage’i inceleyin' },
      { route: 'developers', title: 'Geliştiriciler', text: 'Mağazanızdan veya uygulamanızdan profil ve olay gönderin.', link: 'Geliştirici sayfalarına bakın' },
    ],
  },
  close: {
    title: 'Fikri başka bir biçimde deneyin.',
    text: 'Deneyim Merkezi’nde e-posta, sosyal medya gönderisi, pop-up ve diğerleri için hazır örnekler var.',
    experience: 'Hazır bir örneği deneyin',
    access: 'Erişim nasıl sağlanır',
    signIn: 'Çalışma alanınıza giriş yapın',
  },
};

const enDemo = {
  visualLabel: 'Illustration: a brief becomes an email draft for Auréa Skin, which arrives in a customer’s inbox.',
  flow: { brief: 'Lucy · from a brief', briefText: 'Announce Lavender Night Cream, calm tone.', inbox: 'Engage · to people who agreed' },
  vignette: { send: 'Get the email', hold: 'Held back' },
  stepsLabel: 'Steps of the example',
  steps: { write: 'Write', personalize: 'Personalize', deliver: 'Deliver', results: 'Results' } satisfies Record<EmailStep, string>,
  owners: { lucy: 'Lucy Studio · content', engage: 'Messign Engage · campaign' },
  next: { write: 'Next: personalize', personalize: 'Next: deliver', deliver: 'See the example results', results: 'Start again' } satisfies Record<EmailStep, string>,
  brand: 'Auréa Skin',
  imageAlt: 'A jar of lavender night cream',
  unsubscribe: 'Unsubscribe',
  subject: 'Your evening ritual starts here',
  versions: {
    first: { name: 'First draft', headline: 'A calmer evening, one layer at a time.', body: 'Lavender Night Cream is made for the last quiet step of the day. Smooth it on and let the evening slow down.', button: 'Discover the ritual' },
    shorter: { name: 'Shorter', headline: 'A calmer evening.', body: 'Lavender Night Cream, for the last step of your day.', button: 'Discover the ritual' },
    warmer: { name: 'Warmer', headline: 'Tonight, take a moment for yourself.', body: 'You looked after the day. Let Lavender Night Cream look after the quiet end of it.', button: 'Discover the ritual' },
    button: { name: 'Clearer button', headline: 'A calmer evening, one layer at a time.', body: 'Lavender Night Cream is made for the last quiet step of the day. Smooth it on and let the evening slow down.', button: 'See Lavender Night Cream' },
  } satisfies Record<EmailVersion, { name: string; headline: string; body: string; button: string }>,
  write: {
    title: 'Start from a brief.',
    briefLabel: 'Brief',
    brief: 'Announce Lavender Night Cream to customers who agreed to hear from us. Calm tone, one clear action.',
    changeLabel: 'Ask for a change',
    prepared: 'These versions are prepared for the example.',
    subjectLabel: 'Subject line',
    widthLabel: 'Preview width',
    desktop: 'Desktop',
    mobile: 'Mobile',
  },
  personalize: {
    title: 'Make it personal.',
    text: 'The template keeps a placeholder. Each recipient’s own value fills it.',
    nameLabel: 'First name in the sample profile',
    sampleName: 'Alex',
    useFallback: 'Use fallback text when the name is missing',
    templateLabel: 'In the template',
    greetingBefore: 'Hello ',
    greetingAfter: ',',
    fallback: 'there',
    readsLabel: 'This recipient reads',
    sameSend: 'Others in the same send',
    blocked: 'The name is missing and there is no fallback, so this message is blocked instead of going out with a gap.',
    other: 'Other placeholders fill in your sender name and each recipient’s unsubscribe link.',
  },
  deliver: {
    title: 'Choose who receives it.',
    segmentLabel: 'Segment',
    segmentName: 'Existing customers',
    inSegment: '{count} in the segment',
    consented: '{count} with email consent',
    holdout: 'Hold back 10% who get no email, to compare',
    checksTitle: 'Checked for each message',
    checks: ['Email consent', 'Suppressed addresses', 'Quiet hours', 'Frequency limit', 'Monthly budget', 'Unsubscribe link'],
    samplesTitle: 'Four sample recipients',
    unnamed: 'Recipient without a name',
    samples: ['Sam', 'Robin', 'Noor'],
    outcomes: {
      send: 'Would be sent',
      suppressed: 'Blocked: suppressed address',
      capped: 'Blocked: frequency limit reached',
      quiet: 'Waits until quiet hours end',
      missing: 'Blocked: a value is missing',
    } satisfies Record<EmailOutcomeKey, string>,
    inboxTitle: 'In the inbox',
    now: 'now',
    inboxEmpty: 'Nothing arrives: this message is blocked.',
  },
  results: {
    title: 'Read what happened.',
    sample: 'Sample numbers, not the result of a real campaign.',
    total: '{count} people with email consent',
    sent: 'Sent or delivered',
    blocked: 'Blocked before sending',
    bounced: 'Failed or bounced',
    heldOut: 'Held back, no email by design',
    suppressed: 'Suppressed address: {count}',
    capped: 'Frequency limit: {count}',
    compare: 'The held-back group gets no email, so there is something to compare the others with.',
  },
};

const trDemo: typeof enDemo = {
  visualLabel: 'Temsili anlatım: bir fikir Auréa Skin için e-posta taslağına dönüşür ve müşterinin gelen kutusuna ulaşır.',
  flow: { brief: 'Lucy · bir fikirden', briefText: 'Lavantalı Gece Kremi’ni duyur, sakin bir ton.', inbox: 'Engage · izin veren kişilere' },
  vignette: { send: 'E-postayı alır', hold: 'Dışarıda' },
  stepsLabel: 'Örneğin adımları',
  steps: { write: 'Yazın', personalize: 'Kişiselleştirin', deliver: 'Gönderim', results: 'Sonuçlar' },
  owners: { lucy: 'Lucy Studio · içerik', engage: 'Messign Engage · kampanya' },
  next: { write: 'Sıradaki: kişiselleştirme', personalize: 'Sıradaki: gönderim', deliver: 'Örnek sonuçları görün', results: 'Baştan başlayın' },
  brand: 'Auréa Skin',
  imageAlt: 'Lavantalı gece kremi kavanozu',
  unsubscribe: 'Abonelikten çıkın',
  subject: 'Akşam ritüeliniz burada başlıyor',
  versions: {
    first: { name: 'İlk taslak', headline: 'Daha sakin bir akşam, katman katman.', body: 'Lavantalı Gece Kremi günün son sessiz adımı için hazırlandı. Sürün ve akşamın yavaşlamasına izin verin.', button: 'Ritüeli keşfedin' },
    shorter: { name: 'Daha kısa', headline: 'Daha sakin bir akşam.', body: 'Günün son adımı için Lavantalı Gece Kremi.', button: 'Ritüeli keşfedin' },
    warmer: { name: 'Daha sıcak', headline: 'Bu akşam kendinize bir an ayırın.', body: 'Gün boyu her şeyle ilgilendiniz. Günün sessiz sonunu Lavantalı Gece Kremi’ne bırakın.', button: 'Ritüeli keşfedin' },
    button: { name: 'Daha net düğme', headline: 'Daha sakin bir akşam, katman katman.', body: 'Lavantalı Gece Kremi günün son sessiz adımı için hazırlandı. Sürün ve akşamın yavaşlamasına izin verin.', button: 'Lavantalı Gece Kremi’ni inceleyin' },
  },
  write: {
    title: 'Bir fikirle başlayın.',
    briefLabel: 'Fikir',
    brief: 'Lavantalı Gece Kremi’ni, bizden haber almayı kabul eden müşterilere duyur. Sakin bir ton, tek bir net adım.',
    changeLabel: 'Bir değişiklik isteyin',
    prepared: 'Bu sürümler örnek için önceden hazırlandı.',
    subjectLabel: 'Konu satırı',
    widthLabel: 'Önizleme genişliği',
    desktop: 'Masaüstü',
    mobile: 'Mobil',
  },
  personalize: {
    title: 'Kişiye özel hâle getirin.',
    text: 'Şablonda bir yer tutucu durur. Her alıcının kendi değeri onu doldurur.',
    nameLabel: 'Örnek profildeki ad',
    sampleName: 'Deniz',
    useFallback: 'Ad eksikse yedek metni kullan',
    templateLabel: 'Şablonda',
    greetingBefore: 'Merhaba ',
    greetingAfter: ',',
    fallback: 'değerli müşterimiz',
    readsLabel: 'Bu alıcının okuduğu',
    sameSend: 'Aynı gönderimdeki diğerleri',
    blocked: 'Ad eksik ve yedek metin yok; bu mesaj boşlukla gitmek yerine engellenir.',
    other: 'Diğer yer tutucular gönderen adınızı ve her alıcının abonelikten çıkma bağlantısını doldurur.',
  },
  deliver: {
    title: 'Kimin alacağını seçin.',
    segmentLabel: 'Segment',
    segmentName: 'Mevcut müşteriler',
    inSegment: 'Segmentte {count} kişi',
    consented: '{count} kişinin e-posta izni var',
    holdout: 'Karşılaştırma için %10’luk grubu e-postasız bırakın',
    checksTitle: 'Her mesaj için kontrol edilenler',
    checks: ['E-posta izni', 'Engelli adresler', 'Sessiz saatler', 'Sıklık sınırı', 'Aylık bütçe', 'Abonelikten çıkma bağlantısı'],
    samplesTitle: 'Dört örnek alıcı',
    unnamed: 'Adı olmayan alıcı',
    samples: ['Ege', 'Ada', 'Umut'],
    outcomes: {
      send: 'Gönderilir',
      suppressed: 'Engellendi: engelli adres',
      capped: 'Engellendi: sıklık sınırı doldu',
      quiet: 'Sessiz saatler bitene kadar bekler',
      missing: 'Engellendi: eksik değer var',
    },
    inboxTitle: 'Gelen kutusunda',
    now: 'şimdi',
    inboxEmpty: 'Hiçbir şey ulaşmaz: bu mesaj engellendi.',
  },
  results: {
    title: 'Ne olduğunu okuyun.',
    sample: 'Örnek sayılardır, gerçek bir kampanyanın sonucu değildir.',
    total: 'E-posta izni olan {count} kişi',
    sent: 'Gönderildi veya teslim edildi',
    blocked: 'Gönderimden önce engellendi',
    bounced: 'Başarısız veya geri döndü',
    heldOut: 'Bilerek e-posta almayan grup',
    suppressed: 'Engelli adres: {count}',
    capped: 'Sıklık sınırı: {count}',
    compare: 'Dışarıda bırakılan grup e-posta almaz; böylece diğerlerini karşılaştıracak bir grup olur.',
  },
};

export const emailCopy = { en: { page: enPage, demo: enDemo }, tr: { page: trPage, demo: trDemo } };
export type EmailDemoCopy = typeof enDemo;
