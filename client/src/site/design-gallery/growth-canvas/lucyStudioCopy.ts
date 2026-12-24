export const lucyFormats = ['email', 'social', 'story', 'reel', 'video', 'image', 'sms', 'whatsapp', 'push', 'popup'] as const;
export type LucyFormat = typeof lucyFormats[number];
export const lucyStages = ['create', 'publish', 'engage', 'analyze'] as const;
export type LucyStage = typeof lucyStages[number];

const en = {
  title: 'Lucy Studio | Messign',
  headline: 'One campaign, shaped for every format.',
  lede: 'Follow a prepared campaign for Auréa Skin, a fictional skincare brand, from its brief to the formats, the calendar, a reply and the suggestions around it.',
  notice: 'An illustration with prepared content. Nothing on this page is generated, sent or published.',
  stagesLabel: 'Lucy Studio sections',
  stages: { create: 'Create', publish: 'Publish', engage: 'Engage', analyze: 'Analyze' },
  example: 'Illustrative example',
  create: {
    title: 'Start with one brief.',
    text: 'The product, the audience, the tone and the next step. Every format below keeps the same four.',
    briefTitle: 'Campaign brief',
    fields: [
      ['Product', 'Lavender Night Cream'],
      ['Audience', 'Existing customers who agreed to hear from the brand'],
      ['Tone', 'Calm and sensory'],
      ['Next step', 'Discover the evening ritual'],
    ],
    formatsLabel: 'Choose a format',
    formats: {
      email: { name: 'Email', note: 'Room for the product, the line and one clear action.' },
      social: { name: 'Social post', note: 'A square frame where the picture does most of the work.' },
      story: { name: 'Story', note: 'A tall frame that stays close to the texture.' },
      reel: { name: 'Reel cover', note: 'The same jar after dark, with a short line.' },
      video: { name: 'Video storyboard', note: 'Three planned frames. This is a storyboard, not a finished video.' },
      image: { name: 'Image', note: 'The product picture the other formats are built around.' },
      sms: { name: 'SMS', note: 'The offer in one short message, with the brand named first.' },
      whatsapp: { name: 'WhatsApp', note: 'The same line as a chat message with one reply action.' },
      push: { name: 'Web Push', note: 'A title, one sentence and a small picture.' },
      popup: { name: 'Pop-up', note: 'A storefront greeting that leads to the same next step.' },
    } satisfies Record<LucyFormat, { name: string; note: string }>,
  },
  publish: {
    title: 'Plan the launch week.',
    text: 'The post, the Story and the Reel sit on one calendar. Nothing here is connected to a social account.',
    checkTitle: 'Before anything goes out',
    checks: [
      'Read the product details, links and offer again.',
      'Check who has agreed to receive the message.',
      'For a real post, connect the account and confirm it yourself.',
    ],
  },
  engage: {
    title: 'Answer what the campaign starts.',
    text: 'A sample comment and a sample direct message, each with a reply draft that waits for review.',
  },
  analyze: {
    title: 'Decide what to try next.',
    text: 'Sample posting windows and hashtags for planning. They are not measurements of a real account.',
  },
  close: {
    title: 'Take the campaign further.',
    text: 'See how Messign Engage handles who receives a message, or try a prepared example.',
    engage: 'Explore Messign Engage',
    experience: 'Try a prepared example',
    contact: 'Contact us',
    signIn: 'Sign in to your workspace',
  },
};

const tr: typeof en = {
  title: 'Lucy Studio | Messign',
  headline: 'Tek kampanya, her biçime uygun.',
  lede: 'Kurgusal cilt bakım markası Auréa Skin için hazırlanan kampanyayı izleyin: fikirden farklı biçimlere, yayın takvimine, örnek bir yanıta ve önerilere.',
  notice: 'Hazır içerikle oluşturulmuş temsili bir örnektir. Bu sayfada hiçbir şey üretilmez, gönderilmez veya yayınlanmaz.',
  stagesLabel: 'Lucy Studio bölümleri',
  stages: { create: 'Üret', publish: 'Yayınla', engage: 'Etkileşim', analyze: 'Analiz et' },
  example: 'Temsili örnek',
  create: {
    title: 'Tek bir kampanya fikriyle başlayın.',
    text: 'Ürün, hedef kitle, üslup ve sonraki adım. Aşağıdaki her biçim bu dört bilgiyi korur.',
    briefTitle: 'Kampanya özeti',
    fields: [
      ['Ürün', 'Lavantalı Gece Kremi'],
      ['Hedef kitle', 'Markadan haber almayı kabul eden mevcut müşteriler'],
      ['Üslup', 'Sakin ve duyulara seslenen'],
      ['Sonraki adım', 'Akşam ritüelini keşfedin'],
    ],
    formatsLabel: 'Bir biçim seçin',
    formats: {
      email: { name: 'E-posta', note: 'Ürüne, ana cümleye ve tek bir net adıma yer açar.' },
      social: { name: 'Sosyal medya gönderisi', note: 'Sözü görsele bırakan kare bir tasarım.' },
      story: { name: 'Hikâye', note: 'Ürünün dokusuna yaklaşan dikey bir tasarım.' },
      reel: { name: 'Reel kapağı', note: 'Aynı kavanoz, gece ışığında ve kısa bir cümleyle.' },
      video: { name: 'Video taslağı', note: 'Planlanan üç kare. Bu bir çekim taslağıdır, tamamlanmış bir video değildir.' },
      image: { name: 'Görsel', note: 'Diğer biçimlerin temel aldığı ürün görseli.' },
      sms: { name: 'SMS', note: 'Marka adıyla başlayan tek ve kısa bir mesaj.' },
      whatsapp: { name: 'WhatsApp', note: 'Aynı cümle, tek yanıt adımı olan bir sohbet mesajı olarak.' },
      push: { name: 'Web Push', note: 'Bir başlık, tek cümle ve küçük bir görsel.' },
      popup: { name: 'Pop-up', note: 'Aynı sonraki adıma yönlendiren bir mağaza karşılaması.' },
    },
  },
  publish: {
    title: 'Lansman haftasını planlayın.',
    text: 'Gönderi, hikâye ve Reel aynı takvimde durur. Buradaki örnek hiçbir sosyal medya hesabına bağlı değildir.',
    checkTitle: 'Yayına çıkmadan önce',
    checks: [
      'Ürün bilgilerini, bağlantıları ve teklifi yeniden okuyun.',
      'Mesajı almayı kimin kabul ettiğini kontrol edin.',
      'Gerçek bir paylaşım için hesabı bağlayın ve paylaşımı kendiniz onaylayın.',
    ],
  },
  engage: {
    title: 'Kampanyanın başlattığı sorulara yanıt verin.',
    text: 'Örnek bir yorum ve örnek bir özel mesaj. Her birinin yanıt taslağı incelenmeyi bekler.',
  },
  analyze: {
    title: 'Sırada ne deneneceğine karar verin.',
    text: 'Planlama için örnek yayın saatleri ve etiketler. Gerçek bir hesabın ölçümleri değildir.',
  },
  close: {
    title: 'Kampanyayı bir adım ileri taşıyın.',
    text: 'Mesajı kimin alacağına Messign Engage’de nasıl karar verildiğini inceleyin ya da hazır bir örneği deneyin.',
    engage: 'Messign Engage’i inceleyin',
    experience: 'Hazır bir örneği deneyin',
    contact: 'Bize ulaşın',
    signIn: 'Çalışma alanınıza giriş yapın',
  },
};

export const lucyStudioCopy = { en, tr };
export type LucyStudioCopy = typeof en;
