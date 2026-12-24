import type { GroupId, ItemId, MenuId } from './registry';

type MenuCopy = {
  label: string; heading: string; overview: string;
  preview: string; states: readonly string[];
};
type Catalog = {
  menus: Record<Exclude<MenuId, 'company'>, MenuCopy> & { company: Pick<MenuCopy, 'label' | 'heading'> };
  groups: Record<GroupId, string>;
  items: Record<ItemId, string>;
  experience: string; getStarted: string; accountAccess: string;
  examples: {
    cart: string; emailWhatsApp: string; prompt: string; socialLine: string; importLabel: string;
    outcomes: Record<'engagement' | 'automation' | 'enterprise' | 'retention', { title: string; signal: string; result: string }>;
  };
};

export const enNavigation = {
  experience: 'Experience',
  getStarted: 'Get started',
  accountAccess: 'Get started with Messign',
  examples: {
    cart: 'Cart recovery', emailWhatsApp: 'Email · WhatsApp', prompt: 'Launch Safari Runner',
    socialLine: 'Made to move', importLabel: 'Customer profiles',
    outcomes: {
      engagement: { title: 'Recover a cart', signal: 'Cart left behind', result: 'Return to checkout' },
      automation: { title: 'Respond to an event', signal: 'Cart updated', result: 'Journey starts' },
      enterprise: { title: 'Review before sending', signal: 'Draft prepared', result: 'Approved for launch' },
      retention: { title: 'Bring a customer back', signal: 'No order for a while', result: 'A reason to return' },
    },
  },
  menus: {
    products: {
      label: 'Products', heading: 'Messign Engage',
      overview: 'Explore Engage', preview: 'Example journey', states: ['Customer profile', 'Journey segment', 'Eligible channels'],
    },
    lucy: {
      label: 'Lucy Studio', heading: 'Lucy Studio',
      overview: 'Explore Lucy Studio', preview: 'Example campaign', states: ['Email', 'Image', 'Social'],
    },
    messaging: {
      label: 'Messaging', heading: 'Global Messaging',
      overview: 'Explore Global Messaging', preview: 'Illustrative delivery path', states: ['Submit', 'Route', 'Delivery report'],
    },
    solutions: {
      label: 'Solutions', heading: 'Solutions',
      overview: 'Explore solutions', preview: 'Example outcome', states: [],
    },
    resources: {
      label: 'Resources', heading: 'Resources',
      overview: 'Browse resources', preview: 'Developer examples', states: ['Profiles', 'CSV import'],
    },
    company: {
      label: 'Company', heading: 'About Messign',
    },
  },
  groups: {
    communication: 'Communication', onSite: 'On-site', automation: 'Automation', intelligence: 'Intelligence',
    create: 'Create', publish: 'Publish', engage: 'Engage', analyze: 'Analyze',
    services: 'Services', infrastructure: 'Infrastructure', partners: 'Partners', developers: 'Developers',
    industries: 'Industries', goals: 'Goals', learn: 'Learn', build: 'Build', company: 'Company',
  },
  items: {
    email: 'Email Marketing', whatsapp: 'WhatsApp Business', sms: 'SMS Marketing', push: 'Web Push',
    onSiteMarketing: 'On-site Marketing', popups: 'Smart Pop-ups', spin: 'Spin to Win', recommendations: 'Product Recommendations', aiSearch: 'AI Search',
    socialProof: 'Social Proof', personalization: 'Personalization', journeys: 'Customer Journeys',
    triggers: 'Behavioral Triggers', campaignAutomation: 'Campaign Automation', abTesting: 'A/B Testing',
    segmentation: 'Segmentation', profiles: 'Customer Profiles', analytics: 'Analytics', attribution: 'Revenue Attribution',
    brief: 'Campaign brief', reviewCreative: 'Creative review', aiEmail: 'AI Email Designer', aiImage: 'AI Image Generator',
    aiVideo: 'AI Video Generator', socialContent: 'Post & Story Creator', reels: 'Reels Creator', copywriter: 'AI Copywriter',
    instagram: 'Instagram', facebook: 'Facebook', calendar: 'Content Calendar', scheduling: 'Post Scheduling',
    mediaLibrary: 'Media Library', inbox: 'Unified Inbox', directMessages: 'Direct Messages', comments: 'Comment Management',
    autoReplies: 'AI Auto Replies', socialAnalytics: 'Social Analytics', audienceInsights: 'Audience Insights',
    contentPerformance: 'Content Performance',
    wholesale: 'Wholesale A2P SMS', enterpriseSms: 'Enterprise SMS', otp: 'OTP & Verification', transactional: 'Transactional SMS',
    connectivity: 'Global Connectivity', routing: 'Intelligent Routing', deliveryAnalytics: 'Delivery Analytics',
    operators: 'Mobile Operators', aggregators: 'SMS Aggregators', becomePartner: 'Become a Partner',
    smpp: 'SMPP & HTTP API', messagingApi: 'API Documentation', networkStatus: 'Network Status',
    ecommerce: 'E-commerce', fashion: 'Fashion', beauty: 'Beauty & Cosmetics', retail: 'Retail', electronics: 'Electronics',
    homeLiving: 'Home & Living', hospitality: 'Travel & Hospitality', engagement: 'Customer engagement',
    automationGoal: 'Marketing automation', enterprise: 'Enterprise controls', acquisition: 'Acquisition', conversion: 'Conversion',
    cartRecovery: 'Cart recovery', retention: 'Retention', loyalty: 'Loyalty', socialGrowth: 'Social growth', guides: 'Guides',
    templates: 'Template library', updates: 'Product updates', helpCenter: 'Help center', customerStories: 'Customer stories',
    developerHub: 'Developer hub', integrations: 'Integrations', about: 'About Messign', contact: 'Contact and access',
    partnerships: 'Partnerships', trust: 'Trust Center', careers: 'Careers',
  },
} satisfies Catalog;

export const trNavigation: Catalog = {
  experience: 'Deneyim',
  getStarted: 'Başlayın',
  accountAccess: 'Messign’i kullanmaya başlayın',
  examples: {
    cart: 'Sepet kurtarma', emailWhatsApp: 'E-posta · WhatsApp', prompt: 'Safari Runner’ı tanıt',
    socialLine: 'Harekete hazır', importLabel: 'Müşteri profilleri',
    outcomes: {
      engagement: { title: 'Sepeti geri kazanın', signal: 'Sepet terk edildi', result: 'Ödemeye dönüş' },
      automation: { title: 'Bir olaya yanıt verin', signal: 'Sepet güncellendi', result: 'Yolculuk başlar' },
      enterprise: { title: 'Gönderimden önce inceleyin', signal: 'Taslak hazırlandı', result: 'Yayın onayı' },
      retention: { title: 'Müşteriyi geri getirin', signal: 'Bir süredir sipariş yok', result: 'Dönmek için bir neden' },
    },
  },
  menus: {
    products: {
      label: 'Ürünler', heading: 'Messign Engage',
      overview: 'Engage’i keşfedin', preview: 'Örnek yolculuk', states: ['Müşteri profili', 'Yolculuk segmenti', 'Uygun kanallar'],
    },
    lucy: {
      label: 'Lucy Studio', heading: 'Lucy Studio',
      overview: 'Lucy Studio’yu keşfedin', preview: 'Örnek kampanya', states: ['E-posta', 'Görsel', 'Sosyal medya'],
    },
    messaging: {
      label: 'Mesajlaşma', heading: 'Küresel Mesajlaşma',
      overview: 'Küresel Mesajlaşmayı keşfedin', preview: 'Örnek teslimat akışı', states: ['Gönderim', 'Yönlendirme', 'Teslimat raporu'],
    },
    solutions: {
      label: 'Çözümler', heading: 'Çözümler',
      overview: 'Çözümleri keşfedin', preview: 'Örnek sonuç', states: [],
    },
    resources: {
      label: 'Kaynaklar', heading: 'Kaynaklar',
      overview: 'Kaynakları inceleyin', preview: 'Geliştirici örnekleri', states: ['Profiller', 'CSV içe aktarma'],
    },
    company: {
      label: 'Şirket', heading: 'Messign hakkında',
    },
  },
  groups: {
    communication: 'İletişim', onSite: 'Site içi', automation: 'Otomasyon', intelligence: 'Müşteri analizi',
    create: 'İçerik üretimi', publish: 'Yayınlama', engage: 'Etkileşim', analyze: 'Analiz',
    services: 'Hizmetler', infrastructure: 'Altyapı', partners: 'İş ortakları', developers: 'Geliştiriciler',
    industries: 'Sektörler', goals: 'Hedefler', learn: 'Öğrenin', build: 'Entegrasyon', company: 'Şirket',
  },
  items: {
    email: 'E-posta pazarlaması', whatsapp: 'WhatsApp Business', sms: 'SMS pazarlaması', push: 'Web push bildirimleri',
    onSiteMarketing: 'Site içi pazarlama', popups: 'Akıllı açılır pencereler', spin: 'Çevir ve kazan', recommendations: 'Ürün önerileri', aiSearch: 'Yapay zekâ ile arama',
    socialProof: 'Sosyal kanıt', personalization: 'Kişiselleştirme', journeys: 'Müşteri yolculukları',
    triggers: 'Davranış tetikleyicileri', campaignAutomation: 'Kampanya otomasyonu', abTesting: 'A/B testleri',
    segmentation: 'Segmentasyon', profiles: 'Müşteri profilleri', analytics: 'Analiz', attribution: 'Gelir ilişkilendirme',
    brief: 'Kampanya özeti', reviewCreative: 'İçerik incelemesi', aiEmail: 'Yapay zekâ ile e-posta tasarımı',
    aiImage: 'Yapay zekâ ile görsel üretimi', aiVideo: 'Yapay zekâ ile video üretimi', socialContent: 'Gönderi ve hikâye tasarımı',
    reels: 'Reels oluşturma', copywriter: 'Yapay zekâ ile metin yazımı', instagram: 'Instagram', facebook: 'Facebook',
    calendar: 'İçerik takvimi', scheduling: 'Gönderi planlama', mediaLibrary: 'Medya kitaplığı', inbox: 'Birleşik gelen kutusu',
    directMessages: 'Doğrudan mesajlar', comments: 'Yorum yönetimi', autoReplies: 'Yapay zekâ ile otomatik yanıtlar',
    socialAnalytics: 'Sosyal medya analizi', audienceInsights: 'Kitle içgörüleri', contentPerformance: 'İçerik performansı',
    wholesale: 'Toptan A2P SMS', enterpriseSms: 'Kurumsal SMS', otp: 'Tek kullanımlık şifre ve doğrulama',
    transactional: 'İşlemsel SMS', connectivity: 'Küresel bağlantı', routing: 'Akıllı yönlendirme',
    deliveryAnalytics: 'Teslimat analizi', operators: 'Mobil operatörler', aggregators: 'SMS toplayıcıları',
    becomePartner: 'İş ortağı olun', smpp: 'SMPP ve HTTP API', messagingApi: 'API belgeleri', networkStatus: 'Ağ durumu',
    ecommerce: 'E-ticaret', fashion: 'Moda', beauty: 'Güzellik ve kozmetik', retail: 'Perakende', electronics: 'Elektronik',
    homeLiving: 'Ev ve yaşam', hospitality: 'Seyahat ve konaklama', engagement: 'Müşteri etkileşimi',
    automationGoal: 'Pazarlama otomasyonu', enterprise: 'Kurumsal kontroller', acquisition: 'Müşteri kazanımı',
    conversion: 'Dönüşüm', cartRecovery: 'Sepet kurtarma', retention: 'Müşteriyi elde tutma', loyalty: 'Sadakat',
    socialGrowth: 'Sosyal medyada büyüme', guides: 'Rehberler', templates: 'Şablon kitaplığı', updates: 'Ürün güncellemeleri',
    helpCenter: 'Yardım merkezi', customerStories: 'Müşteri hikâyeleri', developerHub: 'Geliştirici merkezi',
    integrations: 'Entegrasyonlar', about: 'Messign hakkında', contact: 'İletişim ve erişim',
    partnerships: 'İş ortaklıkları', trust: 'Güven merkezi', careers: 'Kariyer',
  },
};

export function navigationCopy(locale: string): Catalog {
  return locale === 'tr' ? trNavigation : enNavigation;
}
