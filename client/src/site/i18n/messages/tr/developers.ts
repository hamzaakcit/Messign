import type { RichText } from '../../rich';

/**
 * Geliştiriciler sayfası, istek gezgini ve istek yolu metinleri. Satır içi kod RichText parçaları olarak yazılır: bir metin
 * ya da { code } (<code> olarak gösterilir). İstek gövdeleri, JSON, yollar ve yer tutucu sunucu burada değildir; çevrilmezler.
 */
export const developers = {
  meta: {
    title: 'Messign geliştiricileri: API genel bakışı',
    description: 'Yetkili anahtar sahipleri, Messign API’si üzerinden müşteri profillerini ekleyebilir veya güncelleyebilir, olay kaydedebilir ve yolculukları tetikleyebilir.',
  },
  hero: {
    kicker: 'Geliştiriciler',
    title: 'Profilleri, olayları ve yolculuk tetikleyicilerini kendi sisteminizden gönderin.',
    lede: 'Messign Engage API’si müşteri profillerini, izin kayıtlarını, olayları ve yolculuk tetikleyicilerini kabul eder. Her istek bir API anahtarı taşır ve her anahtar tek bir kiracıya aittir.',
    engage: 'Bir ekibin Engage’de nasıl çalıştığını görün',
    api: 'API genel bakışını okuyun',
  },
  api: {
    kicker: 'API genel bakışı',
    title: 'Üç JSON POST işlemi, her birinin kendi kuralları var.',
    intro: [
      'Anahtarı ',
      { code: 'x-api-key' },
      ' üstbilgisinde gönderin. Bir işlem seçerek isteğini, yanıtlarını ve bilmeniz gerekenleri görün. Örnekler bu sayfada metindir. Birini seçmek hiçbir şey göndermez.',
    ] as RichText,
    errorsTitle: 'Her işlemin döndürebileceği hatalar',
    errorRegion: 'Hata {status}',
    errors: [
      'API anahtarı yok veya biçimi hatalı',
      'Bilinmeyen veya iptal edilmiş bir anahtar',
      'Anahtarın bu işlem için gereken kapsamı yok',
      'Bir alan geçersiz, ya da gövdede organization_id gibi bilinmeyen bir alan var',
      'Anahtar, istek hız sınırını aştı',
    ],
  },
  explorer: {
    label: 'Açıklayıcı örnekler · hiçbiri API’yi çağırmaz',
    group: 'İşlem',
    endpoint: '{method} adresi',
    requestTitle: 'İstek',
    requestRegion: 'İstek örneği',
    copy: 'İsteği kopyala',
    responsesTitle: 'Yanıtlar',
    responseRegion: 'Yanıt {status}: {label}',
    notesTitle: 'Bilmeniz gerekenler',
    scopeNote: [
      'Açıklama amaçlı yer tutucu sunucu; API kaynağı burada yayımlanmıyor. Gereken kapsam: ',
      { codeSlot: 'scope' },
      '.',
    ] as RichText,
    copyStatus: {
      copied: 'İstek örneği kopyalandı.',
      failed: 'Bu tarayıcıda kopyalama çalışmadı. Kopyalamak için metni seçin.',
      unavailable: 'Bu tarayıcıda kopyalama kullanılamıyor. Kopyalamak için metni seçin.',
    },
    operations: {
      profile: {
        button: 'Profil',
        purpose: 'Kendi müşteri kimliğinizle tanımlanan bir müşteri profili oluşturur veya günceller.',
        responses: ['Kaydedilen profil', 'Kanıtsız bir izin'],
        notes: [
          'E-posta veya telefon değiştiğinde önceki değer geçmiş olarak saklanır.',
          'web, api veya içe aktarma yoluyla verilen bir izin kanıt gerektirir. Geri alma kanıt gerektirmez.',
          'Öznitelikler birleştirilir. Boş bir değer o özniteliği kaldırır.',
        ],
      },
      event: {
        button: 'Olay',
        purpose: 'Tek bir istekte en fazla 500 müşteri olayı kaydeder. Her olay, istemci olay kimliğiyle bir kez saklanır.',
        responses: ['Kabul edildi', 'Aynı istek yeniden gönderildi'],
        notes: [
          'Tekrarlanan bir client_event_id tanınır ve yalnızca bir kez saklanır. Tekrar için hiçbir şey saklanmaz.',
          'Var olmayan bir profil için olay, yalnızca o olay için reddedilir. Önce profili ekleyin.',
          'Olay adları lower_snake_case biçimindedir. 500’den fazla olaydan oluşan bir toplu istek 400 döner.',
        ],
      },
      trigger: {
        button: 'Yolculuk tetikleyicisi',
        purpose: 'Tek bir müşteri için API ile tetiklenen bir yolculuk başlatır. Yinelenmeyen istek anahtarı, yeniden denemeyi güvenli kılar.',
        responses: [
          'Yolculuğa kaydedildi',
          'Aynı anahtar ve aynı istek yeniden gönderildi',
          'Müşteri zaten yolculukta',
          'Aynı anahtar, farklı bir istekle',
        ],
        notes: [
          '{key} yolculuk anahtarıdır. Etkin olmalı ve tetikleyicisi API olmalıdır.',
          'Aynı yinelenmeyen istek anahtarıyla tekrarlanan istek, yolculuk o zamandan beri değişmiş olsa bile ilk yanıtı döndürür.',
          'Bilinmeyen bir yolculuk 404 döner. API ile tetiklenmeyen bir yolculuk 409 döner.',
        ],
      },
    },
  },
  tenant: {
    kicker: 'Kimlik doğrulama ve kiracılar',
    title: 'Her istek, anahtarının kiracısına bağlıdır.',
    flowLabel: 'Bir isteğin nasıl denetlendiği',
    steps: {
      key: {
        label: 'API anahtarı',
        text: ['Anahtar ', { code: 'x-api-key' }, ' üstbilgisinde gönderilir. Eksik, biçimi hatalı, bilinmeyen veya iptal edilmiş bir anahtar 401 ile reddedilir.'] as RichText,
      },
      scope: {
        label: 'Kiracı kapsamı',
        text: 'Kiracı, anahtar kaydından gelir. Gövdeden veya üstbilgilerden asla gelmez. Gövde bir kuruluşu belirtiyorsa 400 ile reddedilir.',
      },
      permitted: {
        label: 'İzin verilen istek',
        text: [
          'Her anahtarın kapsamları vardır. Profiller ve olaylar ',
          { code: 'ingest' },
          ' gerektirir. Yolculuk tetikleyicileri ',
          { code: 'journeys:trigger' },
          ' gerektirir. Eksik bir kapsam 403 ile reddedilir.',
        ] as RichText,
      },
    },
    rulesTitle: 'Güvenebileceğiniz davranışlar',
    rules: {
      profiles: {
        label: 'Profiller',
        text: 'Profil başına bir etkin e-posta ve bir etkin telefon. Değişen bir değer, öncekini geçmiş olarak saklar.',
      },
      events: {
        label: 'Olaylar',
        text: ['Bir ', { code: 'client_event_id' }, ' bir kez saklanır. Tekrar ', { code: 'duplicate' }, ' döndürür ve hiçbir şey saklamaz.'] as RichText,
      },
      triggers: {
        label: 'Yolculuk tetikleyicileri',
        text: 'Her yinelenmeyen istek anahtarı için bir kayıt. Aynı istek tekrarlanırsa ilk yanıt döner. Aynı anahtarla farklı bir istek 409 ile reddedilir.',
      },
      tenants: {
        label: 'Kiracılar',
        text: 'Bir kiracının anahtarı, başka bir kiracıdaki bir yolculuğu tetikleyemez veya bir profil için olay kaydedemez. Testler iki durumu da kapsar.',
      },
    },
    keyNote: 'Anahtarlar, bir platform yöneticisi tarafından bir kiracı için verilir. Bu sayfa anahtar vermez ve hiçbir anahtar göstermez.',
  },
  integrations: {
    kicker: 'Entegrasyonlar',
    title: 'API’nin yazdığı, Engage’in gösterdiğidir.',
    text: 'API üzerinden gönderilen profiller, izinler ve olaylar Engage’deki kayıtlara dönüşür: müşterinin profili, izin geçmişi ve yolculuk kayıtları. Kabul edilen bir olay, yolculuk motorunun onu değerlendirmesini de tetikler.',
    items: {
      email: {
        title: 'E-posta',
        text: 'İşletmenin bağladığı bir e-posta hesabından gönderilir. Geri dönen e-posta ve şikayet raporları imzalı bir webhook üzerinden gelir; bir rapor bunu belirttiğinde adres bastırılır. Canlı gönderim, işletme için kaydedilmiş hazırlık maddeleri gerektirir.',
      },
      whatsapp: {
        title: 'WhatsApp',
        text: 'Mesajlar, işletmenin kendi WhatsApp Business hesabında kayıtlı şablonları kullanır. Kurulum işletme bazındadır. İşletmenin hesabıyla canlı doğrulama, bu sayfanın bir özelliği değil, bir kurulum adımıdır.',
      },
      csv: {
        title: 'CSV içe aktarma',
        text: 'Bir kiracı yöneticisi profilleri izin kanıtlarıyla ve siparişlerle birlikte içe aktarır. İçe aktarma bir API anahtarı değil, bir yöneticinin oturumunu gerektirir.',
      },
    },
  },
  docs: {
    kicker: 'Dokümantasyon',
    title: 'Sözleşme anahtar sahiplerine açıktır. Herkese açık bir site yayımlanmamıştır.',
    text: 'API sözleşmesi bir OpenAPI belgesidir. Yetkili anahtar sahipleri bunu API servisinden okuyabilir. Herkese açık bir dokümantasyon sitesi yayımlanmadığından bu sayfa hiçbirine bağlantı vermez.',
  },
  closing: {
    kicker: 'Sonraki',
    title: 'Bu isteklerin beslediği iş akışını görün veya çalışma alanınıza giriş yapın.',
    navLabel: 'Sonraki adımlar',
    engage: 'Engage’de bir ekibin nasıl çalıştığı',
    journeys: 'Yolculuklar ve tetikleyiciler',
    about: 'Messign hakkında',
    login: 'Çalışma alanınıza giriş yapın',
  },
  path: {
    label: 'Açıklayıcı istek yolu · örnek veriler',
    steps: [
      { title: 'Uygulamanız', text: 'x-api-key üstbilgisinde bir API anahtarıyla bir istek gönderir.' },
      {
        title: 'Yetkili istek',
        text: 'Anahtar denetlenir. Eksik veya iptal edilmiş bir anahtar 401 ile reddedilir. Gerekli kapsamı olmayan bir anahtar 403 ile reddedilir.',
      },
      {
        title: 'Kiracı kapsamlı işlem',
        text: 'İşlem, anahtarın kiracısı için çalışır. İstek gövdesi başka bir kuruluşu belirtemez.',
      },
      {
        title: 'Yanıt',
        text: 'Bir JSON gövdesi ve bir durum kodu: başarı için 200 veya 202, geçersiz bir alan için 400.',
      },
    ],
    caption: 'Bir istek: sisteminizden kiracı kapsamlı bir sonuca. Adımlar sırayla çalışır.',
  },
};
