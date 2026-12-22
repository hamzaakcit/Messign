import type { ProductPageContent } from './ProductPage';
import { sharedCopy } from './sharedCopy';

export const smsSteps = ['write', 'length', 'phone'] as const;
export type SmsStep = typeof smsSteps[number];
export const smsVersions = ['first', 'shorter', 'warmer'] as const;
export type SmsVersion = typeof smsVersions[number];

const en = sharedCopy.en;
const tr = sharedCopy.tr;

/*
 * The engage product drafts SMS with Lucy and keeps SMS permission. It does not send SMS: campaigns and journeys send
 * email and WhatsApp only. Every sentence here has to stay within that.
 */
const enPage: ProductPageContent = {
  title: 'SMS Marketing | Messign',
  hero: {
    kicker: 'Messign · SMS Marketing',
    headline: 'Get the short message right.',
    lede: 'Draft a text with Lucy, see how long it really is, and keep each customer’s SMS permission on their record.',
    notice: 'An illustration with sample data. Nothing on this page is sent, and no phone number is used.',
    demo: en.demo,
    access: en.access,
  },
  experience: {
    title: 'Prepare one text, from brief to phone.',
    text: 'A text for Auréa Skin, a fictional skincare brand, in three steps. Edit the message and watch the count change.',
    example: 'Illustrative example',
  },
  capabilities: {
    title: 'What you work with.',
    groups: [
      {
        id: 'write', owner: 'Lucy Studio', title: 'Write with Lucy',
        items: [
          'Draft a text from a description, in Turkish or English.',
          'Edit the draft, or ask Lucy to change it.',
          'Watch the character count, up to 320.',
          'Copy the finished text.',
        ],
      },
      {
        id: 'consent', owner: 'Messign Engage', title: 'SMS permission',
        items: [
          'Keep SMS permission on each customer record.',
          'See when it changed and where the change came from.',
          'Bring permission in from a CSV file, or send changes through the API.',
          'Suppressed numbers are listed on the customer.',
        ],
      },
      {
        id: 'data', owner: 'Messign Engage', title: 'Customer records',
        items: [
          'Keep profiles with their phone number and details.',
          'Bring customers in from a CSV file.',
          'Send profiles and events from your store through the API.',
          'See a customer’s history in one place.',
        ],
      },
      {
        id: 'channels', owner: 'Messign Engage', title: 'Alongside other channels',
        items: [
          'Get email and WhatsApp drafts from the same brief.',
          'Send email and WhatsApp campaigns from Messign.',
          'A journey can check SMS permission when it branches.',
        ],
      },
    ],
  },
  useCases: {
    title: 'Where a team might use it.',
    items: [
      { title: 'Draft a sale announcement', text: 'Write the short version of a campaign and review it before you use it.', flow: ['Brief', 'SMS draft from Lucy', 'Review and copy'] },
      { title: 'Keep SMS permission in one place', text: 'Bring permission in with your customers and see each change later.', flow: ['File or API', 'Customer record', 'Permission history'] },
      { title: 'Write three channels at once', text: 'Start from one brief and adjust each draft on its own.', flow: ['One brief', 'Email, SMS and WhatsApp drafts', 'Review each one'] },
    ],
  },
  faq: {
    title: en.faqTitle,
    items: [
      { question: 'Does Messign send the SMS?', answer: 'Not today. Messign helps you write the text and keep SMS permission on each customer. Campaigns and journeys send email and WhatsApp.' },
      { question: 'Why can one text count as two?', answer: 'A text travels in parts. With the basic SMS alphabet one part holds 160 characters. A letter outside it, such as ğ, ı or ş, or an emoji, lowers that to 70. Some routes use a Turkish alphabet and count differently.' },
      {
        question: 'Is this the same as wholesale SMS?', answer: 'No. This page is about texts to your own customers. Wholesale messaging for operators and aggregators is a separate service.',
        link: { route: 'messaging', label: 'Messaging infrastructure' },
      },
      en.accessQuestion,
    ],
  },
  related: { title: en.relatedTitle, items: [en.related.email, en.related.whatsapp, en.related.lucy] },
  close: en.close,
};

const trPage: ProductPageContent = {
  title: 'SMS Pazarlaması | Messign',
  hero: {
    kicker: 'Messign · SMS Pazarlaması',
    headline: 'Kısa mesajı doğru kurun.',
    lede: 'Lucy ile metni taslak hâline getirin, gerçekte ne kadar uzun olduğunu görün ve her müşterinin SMS iznini kaydında tutun.',
    notice: 'Örnek verilerle hazırlanmış temsili bir anlatımdır. Bu sayfadan hiçbir şey gönderilmez ve telefon numarası kullanılmaz.',
    demo: tr.demo,
    access: tr.access,
  },
  experience: {
    title: 'Tek bir SMS’i fikirden telefona hazırlayın.',
    text: 'Kurgusal cilt bakım markası Auréa Skin için bir SMS, üç adımda. Metni değiştirin ve sayımın değiştiğini görün.',
    example: 'Temsili örnek',
  },
  capabilities: {
    title: 'Neyle çalışırsınız.',
    groups: [
      {
        id: 'write', owner: 'Lucy Studio', title: 'Lucy ile yazın',
        items: [
          'Bir açıklamadan Türkçe veya İngilizce SMS taslağı oluşturun.',
          'Taslağı düzenleyin veya Lucy’den değişiklik isteyin.',
          '320 karaktere kadar karakter sayısını izleyin.',
          'Hazır metni kopyalayın.',
        ],
      },
      {
        id: 'consent', owner: 'Messign Engage', title: 'SMS izni',
        items: [
          'SMS iznini her müşteri kaydında tutun.',
          'Ne zaman ve hangi kaynaktan değiştiğini görün.',
          'İzinleri CSV dosyasından içeri alın veya değişiklikleri API ile gönderin.',
          'Engelli numaralar müşteri kaydında listelenir.',
        ],
      },
      {
        id: 'data', owner: 'Messign Engage', title: 'Müşteri kayıtları',
        items: [
          'Profilleri telefon numarası ve bilgileriyle tutun.',
          'Müşterileri CSV dosyasından içeri alın.',
          'Mağazanızdan profil ve olayları API ile gönderin.',
          'Bir müşterinin geçmişini tek yerde görün.',
        ],
      },
      {
        id: 'channels', owner: 'Messign Engage', title: 'Diğer kanallarla birlikte',
        items: [
          'Aynı fikirden e-posta ve WhatsApp taslağı da alın.',
          'E-posta ve WhatsApp kampanyalarını Messign’den gönderin.',
          'Bir yolculuk dallanırken SMS iznine bakabilir.',
        ],
      },
    ],
  },
  useCases: {
    title: 'Bir ekip nerede kullanabilir.',
    items: [
      { title: 'İndirim duyurusu taslağı', text: 'Kampanyanın kısa hâlini yazın ve kullanmadan önce gözden geçirin.', flow: ['Fikir', 'Lucy’den SMS taslağı', 'Gözden geçirip kopyalayın'] },
      { title: 'SMS iznini tek yerde tutun', text: 'İzinleri müşterilerinizle birlikte içeri alın ve her değişikliği sonradan görün.', flow: ['Dosya veya API', 'Müşteri kaydı', 'İzin geçmişi'] },
      { title: 'Üç kanalı birlikte yazın', text: 'Tek bir fikirden başlayın ve her taslağı ayrı ayrı düzenleyin.', flow: ['Tek fikir', 'E-posta, SMS ve WhatsApp taslağı', 'Her birini inceleyin'] },
    ],
  },
  faq: {
    title: tr.faqTitle,
    items: [
      { question: 'SMS’i Messign mi gönderiyor?', answer: 'Bugün hayır. Messign metni yazmanıza ve SMS iznini her müşteride tutmanıza yardım eder. Kampanyalar ve yolculuklar e-posta ve WhatsApp gönderir.' },
      { question: 'Tek bir SMS neden iki sayılabilir?', answer: 'SMS parçalar hâlinde iletilir. Temel SMS alfabesiyle bir parça 160 karakter alır. ğ, ı, ş gibi alfabe dışı bir harf veya bir emoji bunu 70’e düşürür. Bazı hatlar Türkçe alfabe kullanır ve farklı sayar.' },
      {
        question: 'Bu, toptan SMS ile aynı şey mi?', answer: 'Hayır. Bu sayfa kendi müşterilerinize yazdığınız mesajlarla ilgilidir. Operatörler ve toplayıcılar için toptan mesajlaşma ayrı bir hizmettir.',
        link: { route: 'messaging', label: 'Mesajlaşma altyapısı' },
      },
      tr.accessQuestion,
    ],
  },
  related: { title: tr.relatedTitle, items: [tr.related.email, tr.related.whatsapp, tr.related.lucy] },
  close: tr.close,
};

const enDemo = {
  visualLabel: 'Illustration: a brief becomes a short text for Auréa Skin, shown on a phone, with its length and the SMS permission checked.',
  flow: { start: 'Lucy · from a brief', startText: 'A weekend note, short and calm.', end: 'Before it goes anywhere', oneEnd: '1 part · permission on record', manyEnd: '{count} parts · permission on record' },
  stepsLabel: 'Steps of the example',
  steps: { write: 'Write', length: 'Length', phone: 'On a phone' } satisfies Record<SmsStep, string>,
  owners: { write: 'Lucy Studio · draft', length: 'Illustration · how SMS is counted', phone: 'Illustration · before sending' } satisfies Record<SmsStep, string>,
  next: { write: 'Next: check the length', length: 'Next: see it on a phone', phone: 'Start again' } satisfies Record<SmsStep, string>,
  brand: 'Auréa Skin',
  sender: 'AUREA SKIN',
  versions: {
    first: { name: 'First draft', text: 'Auréa Skin: Lavender Night Cream is here for calmer evenings. Discover it at aurea.example/night' },
    shorter: { name: 'Shorter', text: 'Auréa Skin: Meet Lavender Night Cream: aurea.example/night' },
    warmer: { name: 'Warmer', text: 'Auréa Skin: A quiet moment for you tonight. Lavender Night Cream is ready: aurea.example/night' },
  } satisfies Record<SmsVersion, { name: string; text: string }>,
  write: {
    title: 'Start from a brief.',
    briefLabel: 'Brief',
    brief: 'A weekend note about Lavender Night Cream. Short and calm, with the brand named first.',
    changeLabel: 'Ask for a change',
    prepared: 'These versions are prepared for the example.',
    fieldLabel: 'SMS message',
    counter: '{count} of 320 characters',
  },
  length: {
    title: 'See how it is counted.',
    text: 'A long text travels in parts. Some characters make each part shorter.',
    nameLabel: 'First name in the sample profile',
    sampleName: 'Alex',
    useName: 'Start with the customer’s name',
    greeting: '{name}, ',
    variantLabel: 'Characters',
    plain: 'Plain text',
    special: 'With an emoji',
    part: '1 part',
    parts: '{count} parts',
    used: '{count} characters, {limit} to a part',
    basic: 'Basic SMS alphabet',
    unicode: 'Unicode, because of: {characters}',
    previewLabel: 'The whole message',
  },
  phone: {
    title: 'Check it before it goes.',
    senderLabel: 'Sender name',
    senderRule: 'A sender name is 3 to 11 letters, digits, spaces, dots or hyphens.',
    optOut: 'Add how to stop',
    optOutText: 'Reply STOP to opt out.',
    optOutMissing: 'A marketing text needs to say how to stop.',
    screenLabel: 'On the phone',
    now: 'now',
    listLabel: 'SMS permission of three sample customers',
    people: [['Sam', 'Permission on record', 'ok'], ['Robin', 'No permission recorded', 'stop'], ['Noor', 'Permission withdrawn', 'stop']],
  },
  pictures: { copy: 'Copy draft', granted: 'Permission granted', withdrawn: 'Permission withdrawn', source: 'CSV file', channels: ['Email', 'WhatsApp'] },
};

const trDemo: typeof enDemo = {
  visualLabel: 'Temsili anlatım: bir fikir Auréa Skin için kısa bir SMS’e dönüşür; telefonda görünür, uzunluğu ve SMS izni kontrol edilir.',
  flow: { start: 'Lucy · bir fikirden', startText: 'Hafta sonu için kısa ve sakin bir not.', end: 'Herhangi bir yere gitmeden önce', oneEnd: '1 parça · izin kayıtlı', manyEnd: '{count} parça · izin kayıtlı' },
  stepsLabel: 'Örneğin adımları',
  steps: { write: 'Yazın', length: 'Uzunluk', phone: 'Telefonda' },
  owners: { write: 'Lucy Studio · taslak', length: 'Temsili · SMS nasıl sayılır', phone: 'Temsili · gönderim öncesi' },
  next: { write: 'Sıradaki: uzunluk', length: 'Sıradaki: telefonda görün', phone: 'Baştan başlayın' },
  brand: 'Auréa Skin',
  sender: 'AUREA SKIN',
  versions: {
    first: { name: 'İlk taslak', text: 'Auréa Skin: Lavantalı Gece Kremi ile daha sakin akşamlar. İncelemek için: aurea.example/gece' },
    shorter: { name: 'Daha kısa', text: 'Auréa Skin: Lavantalı Gece Kremi: aurea.example/gece' },
    warmer: { name: 'Daha sıcak', text: 'Auréa Skin: Bu akşam kendinize sakin bir an. Lavantalı Gece Kremi sizi bekliyor: aurea.example/gece' },
  },
  write: {
    title: 'Bir fikirle başlayın.',
    briefLabel: 'Fikir',
    brief: 'Lavantalı Gece Kremi için hafta sonu notu. Kısa ve sakin, marka adı başta.',
    changeLabel: 'Bir değişiklik isteyin',
    prepared: 'Bu sürümler örnek için önceden hazırlandı.',
    fieldLabel: 'SMS metni',
    counter: '320 karakterin {count} karakteri',
  },
  length: {
    title: 'Nasıl sayıldığını görün.',
    text: 'Uzun bir SMS parçalar hâlinde iletilir. Bazı karakterler her parçayı kısaltır.',
    nameLabel: 'Örnek profildeki ad',
    sampleName: 'Deniz',
    useName: 'Müşterinin adıyla başlayın',
    greeting: '{name}, ',
    variantLabel: 'Karakterler',
    plain: 'Sade harflerle',
    special: 'Türkçe harflerle',
    part: '1 parça',
    parts: '{count} parça',
    used: '{count} karakter, parça başına {limit}',
    basic: 'Temel SMS alfabesi',
    unicode: 'Unicode, şunlar yüzünden: {characters}',
    previewLabel: 'Mesajın tamamı',
  },
  phone: {
    title: 'Gitmeden önce kontrol edin.',
    senderLabel: 'Gönderici adı',
    senderRule: 'Gönderici adı 3 ile 11 arasında harf, rakam, boşluk, nokta veya tire olabilir.',
    optOut: 'Nasıl durdurulacağını ekleyin',
    optOutText: 'Almak istemiyorsanız İPTAL yazın.',
    optOutMissing: 'Pazarlama SMS’i nasıl durdurulacağını söylemelidir.',
    screenLabel: 'Telefonda',
    now: 'şimdi',
    listLabel: 'Üç örnek müşterinin SMS izni',
    people: [['Ege', 'İzin kayıtlı', 'ok'], ['Ada', 'Kayıtlı izin yok', 'stop'], ['Umut', 'İzin geri çekildi', 'stop']],
  },
  pictures: { copy: 'Taslağı kopyala', granted: 'İzin verildi', withdrawn: 'İzin geri çekildi', source: 'CSV dosyası', channels: ['E-posta', 'WhatsApp'] },
};

export const smsCopy = { en: { page: enPage, demo: enDemo }, tr: { page: trPage, demo: trDemo } };
export type SmsDemoCopy = typeof enDemo;
