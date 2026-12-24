import type { PublicRouteId } from './registry';

type Destination = PublicRouteId | 'signIn';
type OverviewCopy = {
  readonly title: string;
  readonly description: string;
  readonly intro: string;
  readonly sections: readonly { readonly heading: string; readonly body: string; readonly destination: Destination; readonly label: string }[];
};

export const enRelease = {
  lucy: {
    title: 'Lucy Studio',
    description: 'Plan campaign content across email, imagery and social, and carry a reviewed creative brief into Messign.',
    intro: 'Start with the audience, the offer and the action you want the customer to take. Use that brief to keep your email, visual direction and social copy aligned.',
    sections: [
      { heading: 'Build the campaign brief', body: 'For a running-shoe launch, describe the runner, the feature that matters and the landing page. Keep the promise consistent across subject lines, imagery and calls to action while adapting the length to each format.', destination: 'experience', label: 'Explore a campaign example' },
      { heading: 'Hand off approved creative', body: 'Review the product details, links and offer before moving the creative into a journey. Keep the audience, consent and delivery decision with Engage so the creative brief stays separate from who receives it.', destination: 'engage', label: 'Explore the Engage workflow' },
      { heading: 'Continue in your workspace', body: 'Use your existing Messign account to reach its available creative and social tools.', destination: 'signIn', label: 'Sign in to Messign' },
    ],
  },
  solutions: {
    title: 'Customer engagement solutions',
    description: 'Explore Messign approaches to customer engagement, automation and enterprise controls.',
    intro: 'Choose the problem you want to solve. Start with the customer signal, then decide what should happen and who needs to approve it.',
    sections: [
      { heading: 'Build customer relationships', body: 'Use a consistent customer record and channel preferences to plan messages around an actual customer need, such as a return visit or an unfinished checkout.', destination: 'engagement', label: 'Explore customer engagement' },
      { heading: 'Automate a repeatable decision', body: 'Define the entry trigger, wait and exit before activating a journey. An order completion can stop a cart reminder rather than leave the customer in an unnecessary sequence.', destination: 'automation', label: 'Explore campaign automation' },
      { heading: 'Make ownership explicit', body: 'Agree on who drafts a campaign, who approves it and where the team reviews delivery decisions. Keep that operating model visible when responsibilities span multiple teams.', destination: 'enterprise', label: 'Explore enterprise controls' },
    ],
  },
  experience: {
    title: 'Experience Center',
    description: 'Explore browser-based Messign examples for campaign approval, customer journeys and developer requests.',
    intro: 'Follow the same customer scenario through campaign approval, channel selection and a developer request. The examples use fictional data and run without sending a message.',
    sections: [
      { heading: 'Review a campaign decision', body: 'Open the homepage example and see how a journey moves from preparation to approval. Look for why a sample message is allowed, blocked or made to wait.', destination: 'home', label: 'Explore the campaign approval example' },
      { heading: 'Follow the shopper’s journey', body: 'Explore the Engage page for the customer profile, consent, segment, template and journey examples. Use the section links to inspect the decision you care about.', destination: 'engage', label: 'Explore the customer journey' },
      { heading: 'Read a developer request', body: 'Inspect the prepared profiles and events examples. They show request fields and sample responses without connecting a live tenant or asking for credentials.', destination: 'developers', label: 'Open the request explorer' },
    ],
  },
  resources: {
    title: 'Messign resources',
    description: 'Find Messign product walkthroughs, developer request examples and existing-account access guidance.',
    intro: 'Use these starting points to understand the product workflow, review an integration example or find your workspace access path.',
    sections: [
      { heading: 'Product walkthrough', body: 'Trace customer data through segmentation, message preparation, approval and delivery decisions. The Engage examples show the inputs a team can check before a campaign runs.', destination: 'engage', label: 'Read the Engage walkthrough' },
      { heading: 'Developer integration', body: 'Inspect the sample request structure for profiles and events. Review tenant scope and the examples to understand how your integration should identify customers and journeys.', destination: 'developers', label: 'Read developer resources' },
      { heading: 'Workspace access', body: 'Existing customers can use their workspace sign-in. Review the access page for how Messign provisions accounts and where to start if you are exploring the product.', destination: 'contact', label: 'Read account access guidance' },
    ],
  },
  directory: 'Explore Messign',
  messaging: 'Global Messaging',
  socialLocale: 'en_US',
  previewAlt: 'Messign cobalt paper plane and smartphone',
  emailTemplate: 'Subject: Your order is ready, {{first_name | default: "there"}}',
} satisfies Record<'lucy' | 'solutions' | 'experience' | 'resources', OverviewCopy> & {
  directory: string; messaging: string; socialLocale: string; previewAlt: string; emailTemplate: string;
};

export const trRelease: typeof enRelease = {
  lucy: {
    title: 'Lucy Studio',
    description: 'E-posta, görsel ve sosyal medya için kampanya içeriğini planlayın. Onaylanan kampanya özetini Messign iş akışına taşıyın.',
    intro: 'Önce hedef kitlenizi, teklifinizi ve müşterinin atmasını istediğiniz adımı belirleyin. E-posta, görsel ve sosyal medya metinlerini bu ortak özete göre hazırlayın.',
    sections: [
      { heading: 'Kampanya özetini hazırlayın', body: 'Bir koşu ayakkabısı lansmanı için kime seslendiğinizi, hangi özelliği öne çıkardığınızı ve müşterinin hangi sayfaya gideceğini yazın. Metni her formata göre uyarlayın ve konu satırında, görselde ve çağrı metninde aynı vaadi koruyun.', destination: 'experience', label: 'Bir kampanya örneğini inceleyin' },
      { heading: 'Onaylanan içeriği aktarın', body: 'İçeriği bir müşteri yolculuğuna eklemeden önce ürün bilgilerini, bağlantıları ve teklifi inceleyin. Kitleyi, iletişim iznini ve gönderim kararını Engage’de yönetin.', destination: 'engage', label: 'Engage iş akışını inceleyin' },
      { heading: 'Çalışma alanınızda devam edin', body: 'Çalışma alanınızda sunulan içerik ve sosyal medya araçlarına mevcut Messign hesabınızla erişin.', destination: 'signIn', label: 'Messign’e giriş yapın' },
    ],
  },
  solutions: {
    title: 'Müşteri etkileşimi çözümleri',
    description: 'Messign ile müşteri etkileşimi, kampanya otomasyonu ve kurumsal kontroller için örnek yaklaşımları inceleyin.',
    intro: 'Çözmek istediğiniz sorundan başlayın. Müşteriden gelen sinyali belirleyin, ardından hangi adımın atılacağına ve kimin onay vereceğine karar verin.',
    sections: [
      { heading: 'Müşteri ilişkilerini güçlendirin', body: 'Tek bir müşteri profili ve kanal tercihleriyle, tekrar ziyaret veya yarım kalan alışveriş gibi gerçek bir ihtiyaca uygun mesajlar planlayın.', destination: 'engagement', label: 'Müşteri etkileşimini inceleyin' },
      { heading: 'Tekrarlanan kararları otomatikleştirin', body: 'Yolculuğu başlatmadan önce tetikleyiciyi, bekleme süresini ve çıkış koşulunu belirleyin. Örneğin müşteri siparişini tamamladığında sepet hatırlatmasını durdurun.', destination: 'automation', label: 'Kampanya otomasyonunu inceleyin' },
      { heading: 'Sorumlulukları belirleyin', body: 'Kampanya taslağını kimin hazırlayacağını, kimin onaylayacağını ve ekibin gönderim kararlarını nereden inceleyeceğini belirleyin. Birden fazla ekip çalışsa da sorumluluklar görünür kalsın.', destination: 'enterprise', label: 'Kurumsal kontrolleri inceleyin' },
    ],
  },
  experience: {
    title: 'Deneyim Merkezi',
    description: 'Kampanya onayı, müşteri yolculuğu ve geliştirici istekleri için tarayıcıda çalışan Messign örneklerini inceleyin.',
    intro: 'Aynı müşteri senaryosunu kampanya onayından kanal seçimine ve örnek geliştirici isteğine kadar takip edin. Örnekler kurgusal verilerle çalışır ve mesaj göndermez.',
    sections: [
      { heading: 'Bir kampanya kararını inceleyin', body: 'Ana sayfadaki örnekte yolculuğun hazırlıktan onaya nasıl geçtiğini görün. Örnek mesajın neden gönderilebildiğini, engellendiğini veya bekletildiğini inceleyin.', destination: 'home', label: 'Kampanya onayı örneğini açın' },
      { heading: 'Alışveriş yolculuğunu izleyin', body: 'Engage sayfasında müşteri profili, iletişim izni, segment, şablon ve yolculuk örneklerini inceleyin. İlgilendiğiniz karara bölüm bağlantılarıyla ulaşın.', destination: 'engage', label: 'Müşteri yolculuğunu inceleyin' },
      { heading: 'Örnek geliştirici isteğini okuyun', body: 'Hazır profil ve olay örneklerindeki istek alanlarını ve yanıtları inceleyin. Bunlar canlı bir çalışma alanına bağlanmaz ve erişim bilgisi istemez.', destination: 'developers', label: 'İstek örneklerini açın' },
    ],
  },
  resources: {
    title: 'Messign kaynakları',
    description: 'Messign ürün anlatımları, geliştirici istek örnekleri ve mevcut hesabınıza erişim bilgileri.',
    intro: 'Ürün iş akışını anlamak, bir entegrasyon örneğini incelemek veya çalışma alanınıza erişmek için bu bağlantıları kullanın.',
    sections: [
      { heading: 'Ürün iş akışı', body: 'Müşteri verisinin segmentasyondan mesaj hazırlığına, onaya ve gönderim kararına nasıl taşındığını görün. Engage örnekleri, ekibinizin kampanyadan önce hangi bilgileri kontrol edebileceğini gösterir.', destination: 'engage', label: 'Engage iş akışını okuyun' },
      { heading: 'Geliştirici entegrasyonu', body: 'Profil ve olay isteklerinin yapısını örnekler üzerinden inceleyin. Çalışma alanı kapsamını, müşteri ve yolculuk tanımlayıcılarının nasıl kullanıldığını öğrenin.', destination: 'developers', label: 'Geliştirici kaynaklarını okuyun' },
      { heading: 'Çalışma alanına erişim', body: 'Mevcut müşteriler kendi çalışma alanlarına giriş yapabilir. Hesabın nasıl açıldığını ve ürünü incelemeye nereden başlayabileceğinizi erişim sayfasında bulabilirsiniz.', destination: 'contact', label: 'Hesap erişimi bilgilerini okuyun' },
    ],
  },
  directory: 'Messign’i keşfedin',
  messaging: 'Küresel Mesajlaşma',
  socialLocale: 'tr_TR',
  previewAlt: 'Messign’in kobalt mavisi kâğıt uçağı ve akıllı telefon',
  emailTemplate: 'Konu: Siparişiniz hazır, {{first_name | default: "değerli müşterimiz"}}',
};

export const releaseCatalogs: Readonly<Record<string, typeof enRelease>> = { en: enRelease, tr: trRelease };

export function releaseMessages(localeId: string) {
  return releaseCatalogs[localeId] ?? enRelease;
}
