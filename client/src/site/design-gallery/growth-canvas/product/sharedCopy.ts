import type { PublicRouteId } from '../../../release/registry';
import type { ProductPageContent } from './ProductPage';

/** What several product pages say in the same words. */
type Related = ProductPageContent['related']['items'][number];
type Question = ProductPageContent['faq']['items'][number];
type Shared = {
  demo: string;
  access: string;
  faqTitle: string;
  accessQuestion: Question;
  relatedTitle: string;
  related: Record<'email' | 'whatsapp' | 'lucy' | 'developers', Related>;
  close: ProductPageContent['close'];
};

const card = (route: PublicRouteId, title: string, text: string, link: string): Related => ({ route, title, text, link });

export const sharedCopy: Record<'en' | 'tr', Shared> = {
  en: {
    demo: 'Walk through the example',
    access: 'How to get access',
    faqTitle: 'Questions and technical details',
    accessQuestion: {
      question: 'How do we get access?', answer: 'Accounts are set up by the Messign team. Existing customers sign in with the account they already have.',
      link: { route: 'contact', label: 'Access to Messign' },
    },
    relatedTitle: 'Works together with',
    related: {
      email: card('email', 'Email Marketing', 'Write with Lucy and send one email to a segment that agreed to hear from you.', 'Explore Email Marketing'),
      whatsapp: card('whatsapp', 'WhatsApp Business', 'Templates Meta has approved, with a button back to your store.', 'Explore WhatsApp Business'),
      lucy: card('lucy', 'Lucy Studio', 'Content creation: the same campaign as email, social and message formats.', 'Explore Lucy Studio'),
      developers: card('developers', 'Developers', 'Send profiles and events from your store or application.', 'View the developer pages'),
    },
    close: {
      title: 'Try the idea in another format.',
      text: 'The homepage has prepared examples for email, social posts, pop-ups and more.',
      experience: 'Try a prepared example',
      access: 'How to get access',
      signIn: 'Sign in to your workspace',
    },
  },
  tr: {
    demo: 'Örneği adım adım inceleyin',
    access: 'Erişim nasıl sağlanır',
    faqTitle: 'Sorular ve teknik ayrıntılar',
    accessQuestion: {
      question: 'Erişim nasıl sağlanır?', answer: 'Hesapları Messign ekibi açar. Mevcut müşteriler kendi hesaplarıyla giriş yapar.',
      link: { route: 'contact', label: 'Messign erişimi' },
    },
    relatedTitle: 'Birlikte çalışır',
    related: {
      email: card('email', 'E-posta Pazarlaması', 'Lucy ile yazın, sizden haber almayı kabul eden segmente tek bir e-posta gönderin.', 'E-posta Pazarlamasını inceleyin'),
      whatsapp: card('whatsapp', 'WhatsApp Business', 'Meta onaylı şablonlar ve mağazanıza dönen bir düğme.', 'WhatsApp Business’ı inceleyin'),
      lucy: card('lucy', 'Lucy Studio', 'İçerik üretimi: aynı kampanya e-posta, sosyal medya ve mesaj biçimlerinde.', 'Lucy Studio’yu inceleyin'),
      developers: card('developers', 'Geliştiriciler', 'Mağazanızdan veya uygulamanızdan profil ve olay gönderin.', 'Geliştirici sayfalarına bakın'),
    },
    close: {
      title: 'Fikri başka bir biçimde deneyin.',
      text: 'Ana sayfada e-posta, sosyal medya gönderisi, pop-up ve diğerleri için hazır örnekler var.',
      experience: 'Hazır bir örneği deneyin',
      access: 'Erişim nasıl sağlanır',
      signIn: 'Çalışma alanınıza giriş yapın',
    },
  },
};
