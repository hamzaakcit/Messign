/** Ana sayfa metinleri. Kod örnekleri burada değildir; çevrilmezler (../../../compositions.tsx). */
export const home = {
  cinema: {
    title: "Alex’in hikâyesi",
    reminder: "Alex, ayakkabıların hâlâ sepetinde.",
    buyNow: "Şimdi satın al",
    replay: "Hikâyeyi tekrar oynat",
    shoeReminder: "Sapphire Runner hâlâ sepetinde.",
    summary: "Alex beğendiği ayakkabıyı bırakır, sepet hatırlatması alır ve siparişini tamamlamak için geri döner.",
    placeOrder: "Sipariş ver",
    confirmed: "Sipariş onaylandı",
    poweredBy: "Messign altyapısıyla",
    variant: "Safir / Turuncu · US 6",
    choose: "Hangi kanalla başlamak istersiniz?",
    demo: "Sepet kurtarma örneği",
    back: "Kanallara dön",
    email: "E-posta",
    popup: "Açılır pencere",
    push: "Anlık bildirimler",
    voice: "Sesli arama",
  },
  meta: {
    title: 'Messign: müşteri mesajları, gönderilmeden önce onaylanır',
    description:
      'Müşteri yolculukları oluşturun, ekibinizin onaylamasını sağlayın ve kaydedilmiş her gönderim kararını ile engelleme veya bekletme nedenlerini inceleyin.',
  },
  hero: {
    kicker: 'Müşteri etkileşimi',
    title: 'Müşteri mesajları, gönderilmeden önce onaylanır.',
    lede: 'Müşterileriniz için yolculuklar oluşturun, ekibinizin onaylamasını sağlayın ve kaydedilmiş her gönderim kararını ile herhangi bir engelleme veya bekletmenin nedenini inceleyin.',
    explore: 'Engage’i keşfedin',
    howItWorks: 'Nasıl çalıştığını okuyun',
  },
  workflow: {
    kicker: 'Bir ekip nasıl çalışır',
    title: 'Müşteri profilinden onaylı mesaja.',
    lede: 'Bir ekibin kullandığı sırayla yedi adım. Her adım, Engage sayfasındaki kendi bölümünü açar.',
    steps: {
      profiles: { title: 'Profil', text: 'Her müşteri için geçmişiyle birlikte bir kayıt.' },
      consent: { title: 'İzin', text: 'Her kanal ve amaç için kaydedilir.' },
      segments: { title: 'Segment', text: 'Öznitelikler ve sipariş geçmişi üzerinde kurallar.' },
      templates: {
        title: 'Şablon',
        text: 'Değişkenler, mesaj oluşturulurken doldurulur. Doldurulamayan bir mesaj boş olarak gönderilmez, engellenir.',
      },
      journeys: { title: 'Yolculuk', text: 'Sürümler, tetikleyiciler, beklemeler ve dallanmalar.' },
      approval: { title: 'Onay', text: 'Bir yolculuk etkinleştirilmeden önce gereklidir.' },
      'send-decisions': { title: 'Gönderim kararı', text: 'İzin verildi, engellendi veya beklemeye alındı. Her karar kaydedilir.' },
    },
  },
  principles: {
    kicker: 'Denetim',
    title: 'Hazırlayın, onaylayın, açıklayın.',
    items: {
      prepare: { title: 'Hazırlayın', text: 'Bir ekip müşteri, segment, şablon ve yolculuk bağlamını hazırlar.' },
      approve: { title: 'Onaylayın', text: 'Bir yolculuk etkinleştirilmeden önce bir yönetici onayını bekler.' },
      explain: {
        title: 'Açıklayın',
        text: 'Bir gönderim kararı, bir pazarlama mesajının ilerleyip ilerleyemeyeceğini söyler ve engellendiğinde veya beklemeye alındığında nedenini verir.',
      },
    },
    sender:
      'Messign’i kullanan işletme göndericidir. Gönderim hesapları ve kimlik bilgileri o işletmeye aittir. Bir işletme için gönderim kapalı başlar ve istenildiği zaman kapatılabilir.',
  },
  developers: {
    kicker: 'Geliştiriciler',
    title: 'Profiller, olaylar ve yolculuklar için bir API.',
    text: 'Yetkili anahtar sahipleri müşteri profillerini ekleyebilir veya güncelleyebilir, olay kaydedebilir ve yolculukları tetikleyebilir. Her anahtar tek bir kiracıya aittir; başka bir kuruluşu belirten bir istek reddedilir.',
    link: 'Geliştirici genel bakışı',
  },
  controls: {
    kicker: 'Denetimler',
    title: 'Kontrol edebileceğiniz denetimler.',
    items: [
      { title: 'Kiracı ayrımı', text: 'Her API anahtarı tek bir kiracıya aittir. Kiracı verileri tasarım gereği ayrılmıştır.' },
      {
        title: 'Gönderim denetimleri',
        text: 'Bir pazarlama mesajı gönderilmeden önce izin, bastırma, sessiz saatler, sıklık ve bütçe sınırları kontrol edilir.',
      },
      { title: 'Roller', text: 'Yöneticiler gönderim ayarlarını, şablonları ve yolculukları yönetir. Üyeler profilleri ve sonuçları görüntüleyebilir.' },
    ],
    link: 'Denetimler hakkında daha fazlası',
  },
  start: {
    title: 'Engage’de iş akışını görün.',
    text: 'Engage genel bakışıyla başlayın. Entegrasyon yapıyorsanız geliştirici genel bakışını okuyun.',
    explore: 'Engage’i keşfedin',
    developer: 'Geliştirici genel bakışı',
    login: 'Giriş',
  },
  codeStage: {
    tablist: 'İstek örnekleri',
    tabs: {
      http: 'Profil ekleme veya güncelleme',
      track: 'Olay kaydetme',
    },
  },
};
