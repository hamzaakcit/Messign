/**
 * Engage sayfası ve etkileşimli anlatımları. Doğrulanmış davranış dili olduğu gibi korunur: izin verme, engelleme, bekletme,
 * tutma, sağlayıcı kabulü ve sonraki teslim raporu birbirinden ayrı olgulardır; çeviri bunları birleştirmez.
 */
export const engage = {
  meta: {
    title: 'Messign Engage: profiller, izinler, yolculuklar ve onay',
    description:
      'Müşteri profilleri, izin geçmişi, segmentler, şablonlar, yolculuklar, onay ve mesajlar gönderilmeden önce kontrol eden gönderim kararı.',
  },
  hero: {
    kicker: 'Messign Engage',
    title: 'Bağlamdan denetimli göndermeye.',
    lede: 'Ekipler müşteri bağlamı ve izinlerle çalışır. Yolculukların etkinleştirilebilmesi için bir yöneticinin onayı gerekir. Bir pazarlama mesajı gönderim sırasında kontrol edilir; engellenen veya beklemeye alınan bir karar nedenini kaydeder.',
    developer: 'Geliştirici genel bakışı',
    howItWorks: 'Bir ekip nasıl çalışır',
  },
  heroStage: {
    label: 'Açıklayıcı önizleme · örnek veriler',
    profile: {
      title: 'Müşteri profili',
      value: 'Örnek müşteri',
      externalId: 'Dış kimlik',
      externalIdValue: 'customer-1001',
      consentLabel: 'E-posta için pazarlama izni:',
      consentValue: 'Kaydedilmedi',
    },
    journey: {
      title: 'Yolculuk: Takip mesajı',
      approved: 'Onaylandı',
      approvedBy: 'bir yönetici tarafından',
      active: 'Etkin',
      messageStep: 'Mesaj adımı: e-posta, kuyrukta',
    },
    decision: {
      title: 'Gönderim kararı, gönderimde',
      blocked: 'Engellendi',
      reason: 'Bu mesaj gönderilmeden önce pazarlama izni gerekir.',
    },
    caption:
      'Sıra şöyledir: onay, ardından etkinleştirme, ardından gönderimde gönderim kararı. Üç kart aynı örnek müşteriyi anlatır.',
  },
  profiles: {
    kicker: 'Ekibin düzenlediği şey',
    title: 'Müşteri başına bir profil, geçmişi korunarak.',
    text1:
      'Her müşterinin bir profili vardır. Bir profil bir etkin e-posta adresi ve bir etkin telefon numarası tutar. Bir adres veya numara değiştiğinde önceki değer geçmişte kalır; böylece müşteri yine eşleştirilebilir.',
    text2: 'Profiller CSV içe aktarma yoluyla veya API üzerinden eklenir.',
    label: 'Açıklayıcı önizleme · örnek veriler',
    tablist: 'Müşteri bağlamı',
    tabs: {
      profile: 'Profil',
      consent: 'İzin geçmişi',
    },
    profilePanel: {
      title: 'Örnek müşteri',
      note: 'Genel bir örnek, gerçek bir müşteri değil.',
      facts: {
        externalId: 'Dış kimlik',
        externalIdValue: 'customer-1001',
        email: 'E-posta (tek etkin adres)',
        emailValue: 'reader@example.com',
        earlier: 'Önceki adresler',
        earlierValue: 'Bir tane, geçmiş olarak saklanır',
        consent: 'E-posta için pazarlama izni',
        consentValue: 'Geri alındı, en yeni izin kaydına göre',
      },
    },
    consentPanel: {
      title: 'İzin geçmişi, e-posta, pazarlama',
      sourceLabel: 'Kaynak: {source}',
      statuses: {
        granted: 'Verildi',
        revoked: 'Geri alındı',
      },
      ledger: {
        revoked: {
          source: 'Abonelikten çıkma bağlantısı',
          note: 'Yeni bir kayıt olarak kaydedilir. İzni geri almak için kanıt gerekmez.',
        },
        granted: {
          source: 'Web formu',
          note: 'Bir web formundan verilen izin, kanıtını kaydeder: politika sürümünü, zamanı ve IP adresini veya kanalı.',
        },
      },
      current: 'Güncel durum en yeni kayıttır. Önceki kayıtlar düzenlenmez veya silinmez.',
    },
  },
  consent: {
    kicker: 'İzin ve müşteri geçmişi',
    title: 'İzin, üzerine yazılmak yerine geçmiş olarak kaydedilir.',
    text1:
      'İzin, her kanal ve amaç için kaynağı, zamanı ve kanıtıyla birlikte kaydedilir. IYS üzerinden gelmeyen bir izin kanıt gerektirir. Geri alma da kaydedilir ve kanıt gerektirmez.',
    text2:
      'Her değişiklik müşterinin geçmişinde kalır; böylece bir ekip iznin ne zaman ve nasıl verildiğini veya geri alındığını görebilir.',
    sourcesLabel: 'Ürünün kaydettiği izin kaynakları',
    sources: ['IYS', 'Web formu', 'İçe aktarma', 'API', 'Abonelikten çıkma bağlantısı', 'STOP anahtar kelimesi'],
  },
  segments: {
    kicker: 'Segmentler',
    title: 'Bir segment, bir yolculuğun kime ulaşacağına karar verir.',
    text1:
      'Segment; müşteri öznitelikleri, sipariş geçmişi, izin ve iletişim bilgileri üzerinde bir kuraldır. Bir ekip, segmentin bir sürümünü yayımlamadan önce kaç müşterinin eşleştiğini önizleyebilir.',
    text2: 'Zamanlanmış bir segment çalıştırması, eşleşen her müşteriyi çalıştırma başına bir kez bir yolculuğa ekler.',
    exampleLabel: 'Örnek kural · açıklayıcı',
    rule: 'Son 30 günde en az bir siparişi olan ve e-posta izni verilmiş müşteriler.',
    note: 'Önizleme, bir sürüm yayımlanmadan önce eşleşen müşterileri sayar. Silinmiş bir müşteri hiçbir segmentte yer almaz.',
  },
  templates: {
    kicker: 'Şablonlar',
    title: 'Bir şablon değişkenlerini doldurur; doldurmazsa gönderilmez.',
    text1:
      'E-posta şablonları değişken kullanır. Değeri olmayan bir değişken oluşturmayı durdurur; böylece hiçbir mesaj boş bir alanla çıkmaz.',
    text2:
      'Pazarlama e-postası tek tıkla abonelikten çıkma bağlantısı içermelidir. Bu bağlantı yoksa gönderim kararı mesajı reddeder.',
    exampleLabel: 'Örnek şablon · açıklayıcı',
    note: 'first_name için bir değer varsa konu satırı doldurulur. Değer yoksa varsayılan kullanılır.',
  },
  journeys: {
    kicker: 'Yolculuğu kurun',
    title: 'Bir yolculuk, her biri tek bir işi olan adımlardan oluşan bir dizidir.',
    text: 'Bir yolculuğun sürümleri vardır. Bir sürümün bir tetikleyicisi, adımları ve isteğe bağlı bir tutma grubu bulunur. Ne yaptığını görmek için bir adım seçin.',
    label: 'Açıklayıcı sıra · örnek veriler',
    stepsLabel: 'Yolculuk adımları',
    note: 'Sırayla okunan tek bir örnek yol. Dallanmalar, olay beklemeleri ve tutma grupları bu sırada gösterilmez.',
    steps: {
      trigger: {
        label: 'Tetikleyici',
        example: 'Örnek: bir sipariş verildi olayı',
        purpose: 'Yolculuğa hangi müşterilerin başlayacağını belirler.',
        behaviour: [
          'Tetikleyici bir olay, bir API çağrısı, bir tarih özniteliği veya bir segment olabilir.',
          'Yolculukta zaten olan bir müşteri yeniden kaydedilmez. Yeniden giriş, yolculuk izin vermedikçe kapalıdır.',
          'Bir segment tetikleyicisi, eşleşen her müşteriyi zamanlanmış çalıştırma başına bir kez kaydeder.',
        ],
      },
      wait: {
        label: 'Bekleme',
        example: 'Örnek: 60 dakika bekle',
        purpose: 'Müşterinin çalışmasını bir sonraki adımdan önce duraklatır.',
        behaviour: [
          'Sabit bir bekleme en az bir dakikadır.',
          'Bir olayı bekleyen adım, olay geldiğinde veya zaman aşımı dolduğunda biter. Ardından yolculuk, yapılandırıldığı gibi devam eder veya çıkar.',
        ],
      },
      message: {
        label: 'Mesaj',
        example: 'Örnek: bir şablondan e-posta',
        purpose: 'Onaylı bir şablondan müşteri için bir mesaj oluşturur.',
        behaviour: [
          'Mesajı oluşturmak onu göndermez. Mesaj kuyruğa alınır ve gönderim kapısı gönderimde karar verir.',
          'Adım, işletmenin o kanal için tek etkin hesabını kullanır. Hiç hesap yoksa veya birden fazla varsa adım, tahmin etmek yerine başarısız olur.',
          'Tutma grubundaki bir müşterinin bu adımı tutulmuş olarak kaydedilir ve mesaj oluşturulmaz.',
        ],
      },
      exit: {
        label: 'Çıkış',
        example: 'Örnek: çalışma sona erer',
        purpose: 'Müşterinin bu yolculuktaki çalışmasını sonlandırır.',
        behaviour: [
          'Müşterinin çalışması burada biter. Yeniden girişe izin verilmişse, sonraki bir tetikleyici yolculuğu yeniden başlatabilir.',
        ],
      },
    },
  },
  approval: {
    kicker: 'Etkinleştirmeden önce onay',
    title: 'Bir yönetici onaylayıp etkinleştirmeden hiçbir şey çalışmaz.',
    text: 'Bir yolculuk sürümü, etkinleştirilmeden önce onaylanmalıdır. Onay ve etkinleştirme, kimin ve ne zaman yaptığıyla kaydedilir. Etkin bir yolculuk istenildiği zaman devre dışı bırakılabilir.',
    timelineLabel: 'Taslaktan gönderim kararına',
    moments: {
      draft: { title: 'Taslak sürüm', text: 'Bir ekip sürümü hazırlar. Bir taslak hiçbir adımı çalıştırmaz.' },
      approval: { title: 'Onay', text: 'Bir yönetici sürümü onaylar. Onaylayan ve zaman kaydedilir.' },
      activation: { title: 'Etkinleştirme', text: 'Sürüm etkin olur. Sürüm hâlâ taslaksa etkinleştirme reddedilir.' },
      dispatch: {
        title: 'Mesaj gönderimi',
        text: 'Kuyruktaki bir mesaj, herhangi bir gönderimden önce gönderim kapısına ulaşır.',
        note: 'Mesaj oluşturmak onu göndermez.',
      },
      decision: { title: 'Gönderim kararı', text: 'Kapı bu mesaj için sonucu kaydeder.', outcome: ': {decision}' },
    },
    note: 'Bu yolculuk sürümü için etkinleştirmeden önce hiçbir şey çalışmaz; bu nedenle mesaj adımlarının henüz kararları yoktur. Diğer yolculuklar ve mesajlar kendi kararlarına sahiptir.',
  },
  decisions: {
    kicker: 'Gönderim kararı',
    title: 'Bir pazarlama mesajı, yalnızca bir gönderim kararı izin verdikten sonra gönderilir.',
    text: 'Bir örnek mesaj için kapının neyi kaydettiğini görmek üzere bir sonuç seçin.',
    label: 'Açıklayıcı önizleme · örnek veriler',
    groupLabel: 'İncelenecek sonuç',
    codeLabel: 'Kod: {code}',
    reasonsHeading: 'Kaydedilen nedenler',
    noReasons: 'Hiçbir neden listelenmez. Karar, allowed kodunu ve boş bir neden listesini taşır.',
    messageLabel: 'Mesaj:',
    inspectHeading: 'Ekibin sonradan inceleyebileceği şeyler',
    consentInForce: 'Karar anında geçerli izin: {consent}',
    checksHeading: 'Gönderim kararının kontrol ettikleri',
    checks: [
      'Bir mesaj gönderilmeden önce gönderim kararı bastırmayı ve bütçe sınırını kontrol eder.',
      'Bir pazarlama mesajı gönderilmeden önce ayrıca müşterinin iznini, sessiz saatleri ve sıklık sınırını kontrol eder.',
      'Canlı gönderim için hazırlık maddelerini de kontrol eder.',
      'Bir kontrolü geçemeyen mesaj engellenir. Sessiz saatler veya WhatsApp’ın 24 saatlik alıcı sınırı, mesajı bunun yerine beklemeye alabilir.',
      'Müşterinin geçmişi her kararı, engelleme veya bekletme nedenleriyle birlikte kaydeder. İşletme gönderimini istediği zaman kapatabilir.',
    ],
    hold: 'Gönderim kapalıyken hiçbir şey iletilmez ve hiçbir karar satırı yazılmaz. Bu bir bekletmedir, bir karar değildir.',
    outcomes: {
      blocked: {
        button: 'Engellendi: pazarlama izni yok',
        decision: 'Engellendi',
        code: 'no_consent',
        reasons: ['İzin: bu müşteri ve kanal için pazarlama izni kaydedilmemiş.'],
        messageStatus: 'Engellendi. Mesaj gönderilmez.',
        consent: 'Kaydedilmedi',
        trail: [
          'Karar: reddet, kod no_consent, nedeni listelenmiş',
          'Mesaj olayı: engellendi, aynı kodla',
          'Mesaj adımı: kontrol çalışmadan önce mesaj kuyrukta oluşturuldu',
        ],
      },
      defer: {
        button: 'Beklemeye alındı: sessiz saatler',
        decision: 'Beklemeye alındı',
        code: 'quiet_hours',
        reasons: ['Sessiz saatler: işletmenin sessiz saatleri, kendi saat diliminde işliyor.'],
        retry: 'Yeniden deneme zamanı: sessiz saatlerin bitişi, karar ile birlikte kaydedilir.',
        messageStatus: 'Hâlâ kuyrukta. Yeniden deneme zamanında yeniden kontrol edilir.',
        consent: 'Verildi (örnek kayıt)',
        trail: [
          'Karar: beklet, kod quiet_hours, yeniden deneme zamanı kaydedilmiş',
          'Mesaj: hâlâ kuyrukta. Bekletme için bir mesaj olayı yazılmaz',
          'Mesaj adımı: mesaj kuyrukta oluşturuldu',
        ],
      },
      allow: {
        button: 'İzin verildi: her kontrol geçti',
        decision: 'İzin verildi',
        code: 'allowed',
        messageStatus: 'Gönderime izin verildi. Gönderim bir sonraki adımda denenir ve sonucu ayrıca kaydedilir.',
        note: 'İzin verilen bir karar, sağlayıcının mesajı kabul ettiğinin veya iletildiğinin kanıtı değildir.',
        consent: 'Verildi (örnek kayıt)',
        trail: [
          'Karar: izin ver, kod allowed, boş bir neden listesiyle',
          'Gönderim denemesi: yalnızca sağlayıcı kabul ederse gönderildi olarak kaydedilir. Aksi halde yeniden deneme veya hata kaydedilir',
          'Teslim raporu: sağlayıcıdan daha sonra gelirse ayrı bir rapor',
        ],
      },
    },
  },
  email: {
    kicker: 'E-posta',
    title: 'E-posta, işletmenin kendi hesabından, tek tıkla abonelikten çıkma ile gider.',
    flowLabel: 'Bir pazarlama e-postası Engage içinde nasıl ilerler',
    steps: {
      account: { title: 'Hesap', text: 'İşletme e-posta hesabını bağlar. E-posta bu hesaptan gönderilir.' },
      template: { title: 'Şablon', text: 'Bir pazarlama e-postası tek tıkla abonelikten çıkma bağlantısı taşır.' },
      decision: {
        title: 'Gönderim kararı',
        text: 'Bağlantısı olmayan bir pazarlama e-postası reddedilir. Canlı gönderim ayrıca işletme için kaydedilmiş hazırlık maddelerini kontrol eder.',
      },
      feedback: {
        title: 'Geri bildirim',
        text: 'Geri dönen e-posta (bounce) ve şikayet raporları imzalı bir webhook üzerinden gelir. Bir rapor bunu belirttiğinde adres bastırılır.',
      },
    },
    note: 'Canlı gönderim, işletme için kaydedilmiş hazırlık maddeleri gerektirir. Bu sayfa canlı gönderimin kullanılabilir olduğunu iddia etmez.',
  },
  closing: {
    kicker: 'Sonraki',
    title: 'Geliştirici genel bakışını okuyun veya çalışma alanınıza giriş yapın.',
    navLabel: 'Sonraki adımlar',
    developer: 'Geliştirici genel bakışı',
    login: 'Çalışma alanınıza giriş yapın',
    howItWorks: 'Bir ekip nasıl çalışır',
  },
};
