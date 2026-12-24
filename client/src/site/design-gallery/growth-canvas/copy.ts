export const goals = ['recovery', 'social', 'loyalty', 'onsite'] as const;
export const studioViews = ['create', 'publish', 'inbox', 'analyze'] as const;
export const tools = ['email', 'image', 'social', 'video', 'popup', 'journey'] as const;
export type Goal = typeof goals[number];
export type StudioView = typeof studioViews[number];
export type Tool = typeof tools[number];
export type Channel = 'email' | 'sms' | 'whatsapp' | 'push' | 'instagram' | 'facebook' | 'popup';

type StoryCopy = {
  tab: string; name: string; signal: string; context: string; rule: string; detail: string;
  title: string; message: string; compact: string; action: string; result: string; complete: string;
};
const en = {
  title: 'Messign | Growth Canvas Review',
  category: 'AI-powered customer engagement',
  headline: ['Turn every', 'interaction', 'into growth.'],
  proposition: 'Create with AI. Connect across email, SMS, WhatsApp, push and social. Automate journeys from first interest to repeat purchase.',
  try: 'Try it yourself', explore: 'Explore platform', demo: 'Illustrative demo',
  canvas: 'Customer Journey', goal: 'Choose a goal', channel: 'Preview a channel',
  signal: 'Customer signal', decision: 'Journey rule', outcome: 'Illustrative outcome',
  facebookEvent: 'Post sparks a DM', facebookSignal: 'Safari Runner launch post',
  preview: 'Preview', replay: 'Reset example', simulate: 'Simulate outcome',
  draft: 'Draft', subject: 'Subject', now: 'now', safari: 'Safari Athletics', runner: 'Safari Runner',
  channels: { email: 'Email', sms: 'SMS', whatsapp: 'WhatsApp', push: 'Web Push', instagram: 'Instagram', facebook: 'Facebook', popup: 'Pop-up' },
  stories: {
    recovery: { tab: 'Cart recovery', name: 'Recover lost sales', signal: 'Cart left open', context: 'Safari Runner added to cart', rule: 'Follow up if no order', detail: 'Wait, check for a purchase, then use an eligible channel.', title: 'Still thinking it over?', message: 'Your Safari Runners are right where you left them.', compact: 'Safari Athletics: Your Safari Runners are still in your cart. Pick up where you left off.', action: 'Return to cart', result: 'Order confirmed', complete: 'Recovery ended. No further reminders.' },
    social: { tab: 'Social discovery', name: 'Turn content into customers', signal: 'Reel sparks a DM', context: 'Safari Runner launch', rule: 'Prepare an assisted reply', detail: 'Bring the campaign and customer question into the same conversation.', title: 'Available in EU 42?', message: 'Yes. Here’s the size guide for Safari Runner.', compact: 'Assisted draft · Ready to review', action: 'Review draft', result: 'Reply draft approved', complete: 'The reply is ready in the example conversation.' },
    loyalty: { tab: 'Loyalty', name: 'Build lasting relationships', signal: 'Returning customer', context: 'Loyalty segment · Birthday this week', rule: 'Offer a birthday reward', detail: 'Use a customer’s occasion and eligible channels.', title: 'A birthday perk for you.', message: 'Celebrate with a little extra on your next run.', compact: 'Safari Athletics: A birthday perk is waiting for your next order.', action: 'View birthday perk', result: 'Repeat purchase', complete: 'Offer redeemed. Profile updated.' },
    onsite: { tab: 'On-site conversion', name: 'Turn visitors into buyers', signal: 'Size guide opened', context: 'Safari Runner product page', rule: 'Show help at the right moment', detail: 'Show a size prompt within the storefront.', title: 'Find your fit.', message: 'Choose your usual fit and get back to the product.', compact: 'Size guide · EU 42', action: 'Find my size', result: 'First order placed', complete: 'Purchase recorded. Pop-up dismissed.' },
  } satisfies Record<Goal, StoryCopy>,
  engage: {
    label: 'Messign Engage', title: 'Everything works. Better together.',
    description: 'From first visit to repeat purchase, keep communication, journeys and customer context together.',
    link: 'Explore Engage',
    connect: 'Connect everywhere', connectText: 'One audience, with templates and approvals for each channel.',
    convert: 'Convert visitors', convertText: 'Bring a relevant experience into the storefront.',
    automate: 'Automate everything', automateText: 'Trigger journeys from behavior and branch on what happens next.',
    know: 'Know your customers', knowText: 'Connect behavior, consent and segment membership.',
    surface: 'Engage workspace', campaign: 'Campaign channels', active: 'Preview selected',
    storefront: 'Storefront', events: 'Behavior view', open: 'Size guide opened',
    onsiteTitle: 'In-store experience', onsiteText: 'Show size guidance on this product page.',
    journey: 'Cart recovery journey', trigger: 'Customer adds a product', branch: 'Purchase recorded?', stop: 'End journey', send: 'Message step',
    profile: 'Customer profile', fixture: 'Sample profile', member: 'Returning customer', consent: 'Email consent', granted: 'Granted',
    segment: 'Segment', order: 'Order confirmed', timeline: 'Recent activity',
    stages: ['Reach', 'Conversion', 'Automation', 'Insight'],
    emailLink: 'Explore email', popupLink: 'Try a pop-up', journeyLink: 'Explore journeys', profileLink: 'Explore customer profiles',
  },
  lucy: {
    label: 'Lucy Studio', title: 'One prompt. An entire campaign.',
    description: 'One prepared campaign as email, social, story and message formats. Nothing is generated or sent here.',
    link: 'Explore Lucy Studio', views: { create: 'Create', publish: 'Publish', inbox: 'Engage', analyze: 'Analyze' },
    workspace: 'Campaign workspace', brand: 'Auréa Skin', campaign: 'The evening ritual',
    prompt: 'Launch a lavender night cream with a calm, sensory campaign.',
    email: 'Launch email', subject: 'Make evening yours.', letter: 'Lavender Night Cream', emailBody: 'A softer end to the day.',
    social: 'Social post', socialLine: 'A moment for yourself.', story: 'Reel cover', storyLine: 'Reset your evening.',
    sms: 'SMS draft', smsBody: 'Meet the evening ritual. Discover Lavender Night Cream.',
    calendar: 'Content calendar', week: 'Launch week', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    instagramPost: 'Instagram launch post', facebookPost: 'Facebook draft', reel: 'Instagram Reel',
    inbox: 'Community inbox', comment: 'Is this part of a night routine?', reply: 'Yes. The campaign includes a simple evening routine you can follow.',
    assisted: 'Assisted draft', commentLabel: 'Comment', dmLabel: 'Direct message', instagram: 'Instagram', facebook: 'Facebook',
    analyze: 'Content activity', opened: 'Launch post ready', viewed: 'Preview reviewed', qualified: 'Response ready for review',
    reviewed: 'Reviewed', prepared: 'Prepared',
  },
  experience: {
    label: 'Experience Center', title: 'Try the tools for yourself.',
    description: 'Pick a format or start with a brief. Explore a prepared example without an account.',
    input: 'Campaign brief', placeholder: 'Describe your campaign idea…', example: 'Introduce a new night cream with a calm evening campaign.',
    submit: 'Preview example', result: 'Prepared example', brief: 'Your brief', link: 'Explore Experience Center', clear: 'Clear preview',
    tools: { email: 'Email', image: 'Image', social: 'Social', video: 'Video', popup: 'Pop-up', journey: 'Journey' },
    examples: { email: 'A lavender launch email with a product feature and one clear action.', image: 'Lavender night cream in late-afternoon light.', social: 'Set aside a quiet moment. Meet the evening ritual.', video: 'A short product film storyboard. Light, texture, and product reveal.', popup: 'Find your evening ritual. Explore the launch collection.', journey: 'Product view → eligible follow-up → stop after purchase.' },
  },
  global: {
    label: 'Global Messaging', title: 'One connection. A world of possibilities.',
    description: 'Explore Messign’s separate messaging offering for enterprises, developers and wholesale partners.',
    capabilities: ['Wholesale A2P', 'Enterprise SMS', 'Intelligent routing', 'Developer APIs'],
    link: 'Explore Messaging', dev: 'Developer resources', illustration: 'Illustrative network artwork',
  },
  close: 'Great things start with a connection.',
  solutions: {
    label: 'Solutions', description: 'Start from the goal that matters to your team.', contact: 'Contact us', industries: 'By industry', all: 'All solutions',
    goals: {
      engagement: { name: 'Customer engagement', detail: 'Profiles, consent, segments and templates in one workspace.' },
      automation: { name: 'Automation', detail: 'Journeys that wait for approval before they run.' },
      enterprise: { name: 'Enterprise controls', detail: 'Tenant separation, send decisions and role limits.' },
    },
  },
};
export type GrowthCopy = typeof en;
const tr: GrowthCopy = {
  title: 'Messign | Growth Canvas İncelemesi',
  category: 'Yapay zekâ destekli müşteri etkileşimi',
  headline: ['Her etkileşimi', 'büyümeye', 'dönüştürün.'],
  proposition: 'Yapay zekâyla içerik üretin. E-posta, SMS, WhatsApp, anlık bildirim ve sosyal medyayı tek yolculukta birleştirin.',
  try: 'Kendiniz deneyin', explore: 'Platformu keşfedin', demo: 'Temsili örnek',
  canvas: 'Müşteri yolculuğu', goal: 'Hedef seçin', channel: 'Kanal önizlemesi seçin',
  signal: 'Müşteri sinyali', decision: 'Yolculuk kuralı', outcome: 'Örnek sonuç',
  facebookEvent: 'Gönderiden özel mesaj geldi', facebookSignal: 'Safari Runner lansman gönderisi',
  preview: 'Önizleme', replay: 'Örneği sıfırla', simulate: 'Sonucu canlandır',
  draft: 'Taslak', subject: 'Konu', now: 'şimdi', safari: 'Safari Athletics', runner: 'Safari Runner',
  channels: { email: 'E-posta', sms: 'SMS', whatsapp: 'WhatsApp', push: 'Web Push', instagram: 'Instagram', facebook: 'Facebook', popup: 'Pop-up' },
  stories: {
    recovery: { tab: 'Sepet hatırlatma', name: 'Yarım kalan alışverişi tamamlatın', signal: 'Alışveriş yarım kaldı', context: 'Safari Runner sepete eklendi', rule: 'Sipariş yoksa hatırlat', detail: 'Bekle, siparişi kontrol et, ardından uygun bir kanal kullan.', title: 'Hâlâ düşünüyor musunuz?', message: 'Safari Runner’larınız sepetinizde sizi bekliyor.', compact: 'Safari Athletics: Safari Runner sepetinizde. Alışverişe kaldığınız yerden devam edin.', action: 'Sepete dön', result: 'Sipariş onaylandı', complete: 'Yolculuk sona erdi. Yeni hatırlatma yok.' },
    social: { tab: 'Sosyal medya', name: 'İçerikle yeni müşterilere ulaşın', signal: 'Reel’den özel mesaj geldi', context: 'Safari Runner lansmanı', rule: 'Yanıt taslağı hazırla', detail: 'Kampanyayı ve müşterinin sorusunu aynı sohbette bir araya getir.', title: '42 numara var mı?', message: 'Evet. Safari Runner beden rehberini buradan inceleyebilirsiniz.', compact: 'Yanıt taslağı · İncelemeye hazır', action: 'Taslağı incele', result: 'Yanıt taslağı onaylandı', complete: 'Yanıt, örnek sohbet içinde hazır.' },
    loyalty: { tab: 'Müşteri sadakati', name: 'Kalıcı müşteri ilişkileri kurun', signal: 'Tekrar gelen müşteri', context: 'Sadakat segmenti · Bu hafta doğum günü', rule: 'Doğum günü fırsatı sun', detail: 'Müşteriye özel günü ve uygun iletişim kanallarını kullan.', title: 'Doğum gününüze özel.', message: 'Bir sonraki koşunuzu küçük bir sürprizle kutlayın.', compact: 'Safari Athletics: Bir sonraki siparişiniz için doğum günü sürpriziniz hazır.', action: 'Fırsatı gör', result: 'Tekrar alışveriş yapıldı', complete: 'Fırsat kullanıldı. Profil güncellendi.' },
    onsite: { tab: 'Site içi dönüşüm', name: 'Ziyaretçileri müşteriye dönüştürün', signal: 'Beden rehberi açıldı', context: 'Safari Runner ürün sayfası', rule: 'Tam gerektiği anda destek sun', detail: 'Beden seçimine ürün sayfasında yardımcı ol.', title: 'Numaranızı bulun.', message: 'Her zamanki numaranızı seçip ürüne dönün.', compact: 'Beden rehberi · 42 numara', action: 'Numaramı bul', result: 'İlk sipariş verildi', complete: 'Alışveriş kaydedildi. Pop-up kapatıldı.' },
  },
  engage: {
    label: 'Messign Engage', title: 'Her şey birlikte daha iyi çalışır.',
    description: 'İlk ziyaretten tekrar alışverişe kadar iletişimi, yolculukları ve müşteri verilerini bir arada yönetin.',
    link: 'Engage’i keşfedin',
    connect: 'Her kanalda ulaşın', connectText: 'Aynı hedef kitle için kanala özel şablon ve onay süreçleri.',
    convert: 'Ziyaretçileri müşteriye dönüştürün', convertText: 'Alışveriş anına uygun bir site içi deneyim sunun.',
    automate: 'Yolculukları otomatikleştirin', automateText: 'Müşteri davranışıyla yolculuğu başlatın, sonraki adıma sonuca göre karar verin.',
    know: 'Müşterilerinizi tanıyın', knowText: 'Davranışları, iletişim izinlerini ve segmentleri bir araya getirin.',
    surface: 'Engage çalışma alanı', campaign: 'Kampanya kanalları', active: 'Seçili önizleme',
    storefront: 'Mağaza görünümü', events: 'Davranış görünümü', open: 'Beden rehberi açıldı',
    onsiteTitle: 'Mağaza içi deneyim', onsiteText: 'Bu ürün sayfasında beden rehberini göster.',
    journey: 'Sepet hatırlatma akışı', trigger: 'Müşteri bir ürün ekledi', branch: 'Sipariş verildi mi?', stop: 'Yolculuğu bitir', send: 'Mesaj adımı',
    profile: 'Müşteri profili', fixture: 'Örnek profil', member: 'Tekrar gelen müşteri', consent: 'E-posta izni', granted: 'Var',
    segment: 'Segment', order: 'Sipariş onaylandı', timeline: 'Son etkinlikler',
    stages: ['Erişim', 'Dönüşüm', 'Otomasyon', 'İçgörü'],
    emailLink: 'E-posta pazarlamasını inceleyin', popupLink: 'Bir pop-up deneyin', journeyLink: 'Yolculukları inceleyin', profileLink: 'Müşteri profillerini inceleyin',
  },
  lucy: {
    label: 'Lucy Studio', title: 'Tek komutla baştan sona bir kampanya.',
    description: 'Hazır bir kampanyayı e-posta, sosyal medya, hikâye ve mesaj biçimlerinde inceleyin. Burada hiçbir şey üretilmez veya gönderilmez.',
    link: 'Lucy Studio’yu keşfedin', views: { create: 'Üret', publish: 'Yayınla', inbox: 'Etkileşim', analyze: 'Analiz et' },
    workspace: 'Kampanya çalışma alanı', brand: 'Auréa Skin', campaign: 'Akşam ritüeli',
    prompt: 'Lavantalı gece kremi için huzurlu ve duyulara hitap eden bir lansman hazırla.',
    email: 'Lansman e-postası', subject: 'Akşam size kalsın.', letter: 'Lavantalı Gece Kremi', emailBody: 'Günün yumuşak kapanışı.',
    social: 'Sosyal medya gönderisi', socialLine: 'Kendinize bir an ayırın.', story: 'Reel kapağı', storyLine: 'Akşamınıza iyi bakın.',
    sms: 'SMS taslağı', smsBody: 'Akşam ritüelinizi keşfedin. Lavantalı Gece Kremiyle tanışın.',
    calendar: 'İçerik takvimi', week: 'Lansman haftası', days: ['Pzt', 'Sal', 'Çar', 'Per', 'Cum'],
    instagramPost: 'Instagram lansman gönderisi', facebookPost: 'Facebook taslağı', reel: 'Instagram Reel',
    inbox: 'Topluluk gelen kutusu', comment: 'Bu ürünü gece rutininde kullanabilir miyim?', reply: 'Evet, kampanyada uygulayabileceğiniz sade bir akşam rutini de var.',
    assisted: 'Destekli yanıt taslağı', commentLabel: 'Yorum', dmLabel: 'Özel mesaj', instagram: 'Instagram', facebook: 'Facebook',
    analyze: 'İçerik etkinliği', opened: 'Lansman gönderisi hazır', viewed: 'Önizleme incelendi', qualified: 'Yanıt incelemeye hazır',
    reviewed: 'İncelendi', prepared: 'Hazır',
  },
  experience: {
    label: 'Deneyim Merkezi', title: 'Örnekleri deneyin.',
    description: 'Bir format seçin veya fikrinizi yazın. Hesap açmadan hazır bir örneği inceleyin.',
    input: 'Kampanya fikri', placeholder: 'Kampanya fikrinizi anlatın…', example: 'Yeni bir gece kremini sakin bir akşam kampanyasıyla tanıt.',
    submit: 'Örneği önizle', result: 'Hazır örnek', brief: 'Kampanya fikriniz', link: 'Deneyim Merkezi’ni keşfedin', clear: 'Önizlemeyi temizle',
    tools: { email: 'E-posta', image: 'Görsel', social: 'Sosyal medya', video: 'Video', popup: 'Pop-up', journey: 'Yolculuk' },
    examples: { email: 'Ürünü öne çıkaran ve net bir yönlendirme sunan lavanta lansmanı e-postası.', image: 'Gün batımına yakın, lavantalı gece kremi.', social: 'Kendinize sessiz bir an ayırın. Akşam ritüeliyle tanışın.', video: 'Kısa ürün filmi taslağı. Işık, doku ve ürünün ortaya çıkışı.', popup: 'Akşam ritüelinizi bulun. Lansman koleksiyonunu keşfedin.', journey: 'Ürün görüntüleme → uygun kanaldan takip → alışveriş sonrası durdur.' },
  },
  global: {
    label: 'Global Messaging', title: 'Tek bağlantı. Sınırları aşan mesajlaşma.',
    description: 'Messign’in kurumlara, geliştiricilere ve toptan mesajlaşma iş ortaklarına sunduğu ayrı altyapıyı keşfedin.',
    capabilities: ['Toptan A2P', 'Kurumsal SMS', 'Akıllı yönlendirme', 'Geliştirici API’leri'],
    link: 'Mesajlaşmayı keşfedin', dev: 'Geliştirici kaynakları', illustration: 'Temsili ağ görseli',
  },
  close: 'Güzel şeyler bir bağlantıyla başlar.',
  solutions: {
    label: 'Çözümler', description: 'Ekibiniz için önemli olan hedeften başlayın.', contact: 'Bize ulaşın', industries: 'Sektöre göre', all: 'Tüm çözümler',
    goals: {
      engagement: { name: 'Müşteri etkileşimi', detail: 'Profiller, izinler, segmentler ve şablonlar tek çalışma alanında.' },
      automation: { name: 'Otomasyon', detail: 'Yayına alınmadan önce onay bekleyen yolculuklar.' },
      enterprise: { name: 'Kurumsal kontroller', detail: 'Hesapların ayrılması, gönderim kararları ve rol sınırları.' },
    },
  },
};

export const growthCopy = { en, tr };
