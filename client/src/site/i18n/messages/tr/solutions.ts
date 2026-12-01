/** Çözüm sayfaları, her biri bir uzantı için. Yollar ve bağlantılar ../../content.ts içindedir; yalnızca sözcükler burada. */
export const solutions = {
  kicker: 'Çözümler',
  pages: {
    engagement: {
      title: 'Kendi mesajlarını onaylayan ekipler için müşteri etkileşimi',
      description:
        'Profiller, izinler, segmentler, şablonlar ve yolculuklar; bir yolculuk çalışmadan önce onay ve pazarlama mesajlarında gönderim kararlarıyla.',
      lede: 'Engage, müşteri profillerini, izinleri ve yolculukları tek bir çalışma alanında tutar. Yolculuklar onay bekler ve bir pazarlama mesajı yalnızca bir gönderim kararı izin verdikten sonra gönderilir.',
      sections: [
        {
          heading: 'Kimin için',
          body: 'Kendi müşterilerini, kendi gönderici kimliğini ve kendi izin kayıtlarını tutan bir işletme için. Messign yazılımı sağlar; gönderen işletmedir.',
        },
        {
          heading: 'Bir ekip ne yapar',
          body: 'Müşteri profillerini yükler veya ekler, izinleri kaydeder, bir segment oluşturur, bir şablon yazar ve bir yolculuk kurar. Bir yönetici, yolculuk etkinleştirilmeden önce onaylar.',
        },
        {
          heading: 'Ekip neyi denetler',
          body: 'Etkinleştirmeden önce onay, pazarlama mesajlarında gönderim kararları, pazarlama e-postasında tek tıkla abonelikten çıkma ve başlangıçta kapalı başlayan bir işletme gönderim anahtarı.',
        },
      ],
      related: {
        engage: { label: 'Engage', detail: 'Müşteri profilinden onaylı mesaja tam iş akışı.' },
        developers: { label: 'Geliştiriciler', detail: 'Profiller, olaylar ve yolculuk tetikleyicileri için API.' },
      },
    },
    automation: {
      title: 'Çalışmadan önce onay bekleyen yolculuklar',
      description:
        'Yolculuk sürümleri, tetikleyiciler, beklemeler ve dallanmalar; etkinleştirmeden önce bir onay adımı ve bir devre dışı bırakma denetimiyle.',
      lede: 'Bir yolculuğun sürümleri vardır. Onaylanmamış bir sürüm etkinleştirilemez ve etkin bir yolculuk istenildiği zaman devre dışı bırakılabilir.',
      sections: [
        {
          heading: 'Tetikleyiciler ve adımlar',
          body: 'Bir yolculuk bir olay, bir API çağrısı, bir tarih özniteliği veya bir segmentle başlayabilir. Adımlar bekleyebilir, dallanabilir, mesaj gönderebilir ve çıkabilir. Karşılaştırma için bir tutma grubu ayrılabilir.',
        },
        {
          heading: 'Mesaj taslakları',
          body: 'Bir yönetici, bir mesaj adımı için taslak isteyebilir. Taslak incelenir ve onay bekler. Hiçbir şey göndermez.',
        },
      ],
      related: {
        journeys: { label: 'Yolculuklar', detail: 'Sürümler, tetikleyiciler ve adımlar.' },
        approval: { label: 'Etkinleştirmeden önce onay', detail: 'Bir yolculuk sürümünün nasıl onaylandığı.' },
      },
    },
    enterprise: {
      title: 'Gönderen işletmenin sahip olduğu, denetlenebilir kontroller',
      description:
        'Kiracı ayrımı, pazarlama mesajlarında gönderim kararları, başlangıçta kapalı bir gönderim anahtarı ve yöneticiler ile üyeler için rol sınırları.',
      lede: 'Bu sayfa teknik denetimleri anlatır. Mesaj göndermeye eşlik eden yasal yükümlülükler, mesajları gönderen işletmede kalır.',
      sections: [
        {
          heading: 'Kiracılar arasındaki ayrım',
          body: 'Her API anahtarı tek bir kiracıya aittir ve farklı bir kuruluşu belirten istek reddedilir. Kiracı verileri tasarım gereği ayrılmıştır.',
        },
        {
          heading: 'Gönderim denetimleri',
          body: 'Bir pazarlama mesajı gönderilmeden önce izin, bastırma, sessiz saatler, sıklık ve bütçe sınırları kontrol edilir. Canlı gönderim için hazırlık maddelerinin de kaydedilmiş olması gerekir. Bir kiracı için gönderim kapalı başlar ve istenildiği zaman kapatılabilir.',
        },
        {
          heading: 'Kimin neyi değiştirebileceği',
          body: 'Yöneticiler gönderim ayarlarını, şablonları ve yolculukları yönetir. Üyeler profilleri ve sonuçları görüntüleyebilir, ancak gönderim denetimlerini değiştiremez.',
        },
      ],
      related: {
        decisions: { label: 'Engage', detail: 'Gönderim kararı, adım adım.' },
        developers: { label: 'Geliştiriciler', detail: 'API ve anahtarların nasıl verildiği.' },
      },
    },
    wholesale: {
      title: 'Mesajlaşma altyapısı ortaklık anlaşmalarıyla görüşülür',
      description: 'Mesajlaşma altyapısı ortaklıkları. Bu sayfa kapsama, ücret veya teslimat rakamlarını yayımlamaz.',
      lede: 'Mesajlaşma altyapısı yazılı ortaklık anlaşmalarıyla sunulur. Bu site kapsama, operatörler, ücretler veya teslimat rakamlarını yayımlamaz.',
      sections: [
        {
          heading: 'Nasıl sunulur',
          body: 'Her düzenleme, satın alan tarafla yazılı olarak kararlaştırılır. Self servis bir ödeme değildir.',
        },
        {
          heading: 'Bu sitenin yayımlamadığı bilgiler',
          body: 'Kapsama, operatörler, ücretler, teslimat rakamları ve herkese açık bir başvuru arayüzü. Bunlar anlaşmaya bağlıdır.',
        },
        {
          heading: 'Engage ile ilişkisi',
          body: 'Engage, bir işletmenin kendi müşterileri için kullandığı bir yazılımdır. Altyapı ortaklıkları ayrı bir ticari konudur.',
        },
      ],
      related: {
        engage: { label: 'Engage', detail: 'Müşteri etkileşim çalışma alanı.' },
      },
    },
  },
};
