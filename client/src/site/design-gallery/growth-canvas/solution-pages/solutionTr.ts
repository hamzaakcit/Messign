import type { SolutionCopy } from './solutionTypes';

const storeEvents = 'Mağazanız sepetleri ve siparişleri API ile Messign’e gönderir.';
const orders = 'Müşterilerinizin siparişleri API veya içe aktarma ile Messign’e gelmiş olmalı.';
const emailConsent = 'Müşteri pazarlama e-postası almayı kabul etmiş olmalı.';
const siteLive = 'Web siteniz Messign’de yayında olmalı. Test modunda pop-up’ı yalnızca kendi test tarayıcılarınız görür.';
const template = 'WhatsApp şablonunuz Meta tarafından onaylanmış olmalı.';
const channelConsent = 'Müşteri o kanaldan pazarlama mesajı almayı kabul etmiş olmalı.';

export const tr: SolutionCopy = {
  notice: 'Kurgusal markalarla hazırlanmış örnekler. Burada hiçbir şey üretilmez, gönderilmez veya kaydedilmez.',
  see: 'Otomasyonları görün',
  access: 'Erişim nasıl sağlanır',
  industryLabel: 'Sektör',
  back: 'Tüm çözümler',
  seeAlso: 'Bunlara da bakın',
  inbox: 'Gelen kutusunda',
  playbookSteps: 'Bu sayfadaki otomasyonlar',
  needs: 'Gerekenler',
  next: 'Sonraki: {name}',
  again: 'Başa dönün',
  explore: { journey: 'Müşteri Yolculuklarını inceleyin', campaign: 'E-posta Pazarlamasını inceleyin', popup: 'Site İçi Pazarlamayı inceleyin', push: 'Web Push’u inceleyin' },
  owners: { journey: 'Messign Engage · yolculuk', campaign: 'Messign Engage · kampanya', popup: 'Messign Engage · pop-up', push: 'Messign Engage · web push' },
  kinds: { start: 'Başlangıç', audience: 'Kime', wait: 'Bekleme', check: 'Kontrol', send: 'Gönderim', show: 'Gösterim', limit: 'Sınır', result: 'Sonuç', end: 'Bitiş' },
  pieces: {
    email: { name: 'E-posta', owner: 'Messign Engage', change: 'Bu e-postayı değiştirin' },
    story: { name: 'Hikâye', owner: 'Lucy Studio · içerik', change: 'Bu gönderiyi değiştirin' },
    popup: { name: 'Pop-up', owner: 'Messign Engage', change: 'Bu pop-up’ı değiştirin' },
  },
  messageLabel: { email: 'E-posta', whatsapp: 'WhatsApp mesajı', push: 'Bildirim', popup: 'Pop-up' },
  windowAlt: 'Akşamüstü bir vitrinde turuncu bağcıklı kobalt mavisi koşu ayakkabısı',
  scenes: { cart: 'Sepette', ordered: 'Teşekkürler, siparişiniz alındı.', again: 'Yeniden hoş geldiniz. Yeni siparişiniz alındı.' },
  sectors: {
    ecommerce: {
      name: 'E-ticaret', product: 'Safari Runner',
      about: 'Safari Athletics, kurgusal bir koşu mağazası',
      title: 'E-ticaret', headline: 'İlk ziyaretten bir sonraki siparişe.',
      lede: 'Ziyaretçiyi ayrılmadan yakalayın, sepeti hatırlatın ve geri dönmesi için bir neden verin.',
      showcase: { title: 'Tek lansman, üç yerde.', text: 'Yeni bir ayakkabı e-posta, hikâye ve pop-up olarak. Görsel ve fikir aynı kalır.' },
      playbook: { title: 'Çevrimiçi mağaza için dört otomasyon.', text: 'Her biri kısadır, net bir bitişi vardır ve mağazanızdan ne gerektiğini söyler.' },
      close: { title: 'Şimdi siz değiştirin.', text: 'Safari Runner e-postasını açın; kendi metninizi, adınızı ve renklerinizi ekleyin.', experience: 'Koşu ayakkabısı e-postasını açın' },
      open: 'E-ticaret sayfasını açın',
    },
    fashion: {
      name: 'Moda', product: 'Liman Kazak',
      about: 'Maison Velin, kurgusal bir triko markası',
      title: 'Moda', headline: 'Yeni sezonu doğru kişilere gösterin.',
      lede: 'Sadık müşterilere ilk bakışı sunun, bedeni yeniden gelene haber verin, kargo ulaştıktan sonra da faydalı olun.',
      showcase: { title: 'Her yerde aynı sezon.', text: 'Koleksiyonun ilk parçası e-posta, hikâye ve pop-up olarak.' },
      playbook: { title: 'Bir koleksiyon için dört otomasyon.', text: 'İkisi satıştan önce, biri sitede, biri teslimattan sonra.' },
      close: { title: 'Şimdi sezonu sizin yapın.', text: 'Liman Kazak e-postasını açın; kendi metninizi, adınızı ve renklerinizi ekleyin.', experience: 'Triko e-postasını açın' },
      open: 'Moda sayfasını açın',
    },
    beauty: {
      name: 'Güzellik ve kozmetik', product: 'Lavantalı Gece Kremi',
      about: 'Auréa Skin, kurgusal bir cilt bakım markası',
      title: 'Güzellik ve kozmetik', headline: 'Rutinin bir parçası olun.',
      lede: 'Kavanoz azalmış olabilecekken yazın, sıradaki adımı önerin, önemli günü hatırlayın.',
      showcase: { title: 'Sakin bir ritüel, üç biçimde.', text: 'Gece kremi e-posta, hikâye ve pop-up olarak, aynı sakin tonda.' },
      playbook: { title: 'Bir rutin için dört otomasyon.', text: 'Müşterinin ne aldığını ve sizinle paylaştığı tarihleri izler. Zamanlamaya siz karar verirsiniz.' },
      close: { title: 'Şimdi kendi markanızla deneyin.', text: 'Gece kremi e-postasını açın; kendi metninizi, adınızı ve renklerinizi ekleyin.', experience: 'Cilt bakımı e-postasını açın' },
      open: 'Güzellik sayfasını açın',
    },
  },
  goals: {
    cartRecovery: {
      name: 'Sepet kurtarma', card: 'Hatırlatın, kanalı seçin, sipariş gelince durun.', open: 'Sepet kurtarma sayfasını açın',
      title: 'Sepet kurtarma', headline: 'Sepete geri getirin.',
      lede: 'Müşteriye izin verdiği kanaldan hatırlatın, sipariş verdiği anda durun.',
      pathLabel: 'Temsili çizim: sepet bırakılır, bir hatırlatma gider ve sipariş yolculuğu bitirir.',
      path: [
        { label: 'Mağazanız', text: 'Bir sepet bırakıldı' },
        { label: 'Bir saat sonra', text: 'Tek ve kısa bir hatırlatma' },
        { label: 'Sipariş', text: 'Yolculuk biter, başka mesaj gitmez' },
      ],
      story: {
        title: 'Deniz ne görür?', text: 'Örnek bir müşteri, bir sepet, bir hatırlatma.',
        moments: [
          { title: 'Sepet bırakılır', text: 'Mağazanız sepetin değiştiğini Messign’e bildirir.' },
          { title: 'Hatırlatma gelir', text: 'Yalnızca Deniz pazarlama e-postası almayı kabul ettiyse gider.' },
          { title: 'Deniz sipariş verir', text: 'Sipariş yolculuğu bitirir; ikinci hatırlatma hiç gönderilmez.' },
        ],
      },
      playbook: { title: 'Sepete dönmenin dört yolu.', text: 'İlkiyle başlayın. Diğerlerini mağazanıza uyduğu yerde ekleyin.' },
      close: { title: 'Tek bir siparişin neyi değiştirdiğini görün.', text: 'Örnek bir sepet yolculuğunu yedi gün boyunca ilerletin, müşterinin ne zaman sipariş vereceğini seçin.', experience: 'Zaman Makinesi’ni açın' },
    },
    retention: {
      name: 'Müşteriyi elde tutma', card: 'İkinci sipariş, yenileme, sessizleşen müşteri, özel gün.', open: 'Elde tutma sayfasını açın',
      title: 'Müşteriyi elde tutma', headline: 'Geri dönmeleri için bir neden verin.',
      lede: 'Siparişten sonra, ürün bitmeden veya müşteri sessizleştiğinde yazın. Herkese aynı anda değil.',
      pathLabel: 'Temsili çizim: sipariş gelir, bir süre sonra mesaj gider ve sonraki sipariş yolculuğu bitirir.',
      path: [
        { label: 'Mağazanız', text: 'Bir sipariş geldi' },
        { label: 'Birkaç gün sonra', text: 'Siparişe uygun bir mesaj' },
        { label: 'Sonraki sipariş', text: 'Yolculuk biter' },
      ],
      story: {
        title: 'Deniz ne görür?', text: 'Örnek bir müşteri, ilk siparişten ikincisine.',
        moments: [
          { title: 'İlk sipariş', text: 'Mağazanız siparişi Messign’e gönderir.' },
          { title: 'Faydalı bir mesaj', text: 'Deniz’e WhatsApp gönderilebiliyorsa WhatsApp, yoksa e-posta.' },
          { title: 'İkinci sipariş', text: 'Yolculuğu bitirir. Ardından başka mesaj gelmez.' },
        ],
      },
      playbook: { title: 'Yazmak için dört neden.', text: 'Her biri müşteri hakkında bildiğiniz bir şeyden başlar.' },
      close: { title: 'Sessizleşen bir müşterinin dönüşünü izleyin.', text: 'Örnek bir geri kazanma yolculuğunu yedi gün boyunca ilerletin, müşterinin ne yapacağını seçin.', experience: 'Zaman Makinesi’ni açın' },
    },
  },
  overview: {
    title: 'Çözümler', kicker: 'Çözümler', headline: 'Sizin sektörünüz. Sizin olanaklarınız.',
    lede: 'Bir sektör seçin. Marka, görsel, mesajlar ve otomasyonlar birlikte değişir.',
    automations: 'Bu sektörün otomasyonları', example: 'Bu örneği değiştirin',
    goalsTitle: 'Ya da bir hedeften başlayın.', goalsText: 'Aynı örnekler, bu kez ulaşmak istediğiniz sonuca göre.',
    teamTitle: 'Kontrol ekibinizde kalır',
    team: { engagement: 'Müşteri etkileşimi', automation: 'Otomasyon', enterprise: 'Kurumsal kontroller' },
    close: { title: 'Kendi markanızla deneyin.', text: 'Bu örnekler Deneyim Merkezi’nde değiştirilmeye hazır.', experience: 'Deneyim Merkezi’ni açın' },
  },
  plays: {
    reminders: {
      name: 'İki hatırlatma', title: 'Sepeti hatırlatın.', text: 'İki kısa e-posta ve net bir bitiş.',
      steps: [['start', 'Müşterinin sepeti değişir'], ['wait', '{wait}'], ['send', 'E-posta: sepette kalan ürün'], ['wait', '{then}'], ['send', 'İkinci ve son e-posta'], ['end', 'Sipariş gelirse yolculuk o anda biter']],
      needs: [storeEvents, emailConsent],
      by: {
        ecommerce: { wait: '1 saat', then: '1 gün', message: { channel: 'email', subject: 'Hâlâ düşünüyor musunuz?', headline: 'Safari Runner’ınız hâlâ burada.', body: 'Seçtiğiniz numarayla sepetinizde bekliyor.', button: 'Sepete dönün' } },
        fashion: { wait: '3 saat', then: '1 gün', message: { channel: 'email', subject: 'Sıcacık bir şey unuttunuz', headline: 'Liman Kazak hâlâ sepetinizde.', body: 'Örgüsüne ve beden tablosuna bir kez daha bakın.', button: 'Sepete dönün' } },
        beauty: { wait: '1 saat', then: '2 gün', message: { channel: 'email', subject: 'Akşam ritüeliniz bekliyor', headline: 'Gece kreminiz hâlâ sepette.', body: 'Günün son sessiz adımı için Lavantalı Gece Kremi.', button: 'Sepete dönün' } },
      },
    },
    channel: {
      name: 'Doğru kanal', title: 'Ulaşabildiğiniz kanalı kullanın.', text: 'Tek hatırlatma: WhatsApp gönderilebilenlere WhatsApp, diğerlerine e-posta.',
      steps: [['start', 'Müşterinin sepeti değişir'], ['wait', '{wait}'], ['check', 'Bu müşteriye WhatsApp gönderilebilir mi?'], ['send', 'Evetse WhatsApp, değilse e-posta'], ['end', 'Sipariş gelirse biter']],
      needs: [template, channelConsent, storeEvents],
      by: {
        ecommerce: { wait: '1 saat', message: { channel: 'whatsapp', body: 'Merhaba Deniz, Safari Runner hâlâ sepetinizde.', button: 'Sepete dönün' } },
        fashion: { wait: '3 saat', message: { channel: 'whatsapp', body: 'Merhaba Deniz, M beden Liman Kazak hâlâ sepetinizde.', button: 'Sepete dönün' } },
        beauty: { wait: '2 saat', message: { channel: 'whatsapp', body: 'Merhaba Deniz, Lavantalı Gece Kremi hâlâ sepetinizde.', button: 'Sepete dönün' } },
      },
    },
    onSite: {
      name: 'Sitede', title: 'Henüz sitedeyken sorun.', text: 'Sepetinde ürün varken duraklayan ziyaretçi için küçük bir pop-up.',
      steps: [['start', 'Sepete bir ürün eklenir'], ['wait', '{wait} hareketsizlik'], ['show', 'Sepete giden bir pop-up'], ['limit', 'Ziyaret başına bir kez, ödeme sırasında değil']],
      needs: ['Siteniz sepete eklemeyi ve ödemenin başladığını bildirmeli.', siteLive],
      by: {
        ecommerce: { wait: '5 dakika', message: { channel: 'popup', format: 'slide', headline: 'Siz hazır olunca.', body: 'Safari Runner sepetinizde.', button: 'Sepete gidin' } },
        fashion: { wait: '10 dakika', message: { channel: 'popup', format: 'slide', headline: 'Bedenden emin değil misiniz?', body: 'Beden tablosu sepetinizden bir adım ötede.', button: 'Beden tablosuna bakın' } },
        beauty: { wait: '5 dakika', message: { channel: 'popup', format: 'slide', headline: 'Acele etmeyin.', body: 'Gece kreminiz sepette.', button: 'Sepete gidin' } },
      },
    },
    push: {
      name: 'Bildirim', title: 'Adını bilmediğiniz ziyaretçilere ulaşın.', text: 'Sepete ürün ekleyip sipariş vermeyenlere bir tarayıcı bildirimi.',
      steps: [['audience', 'Son {wait} içinde sepete ürün ekleyenler'], ['check', 'Aynı günlerde sipariş yok'], ['send', 'Hemen ya da belirlediğiniz saatte bir bildirim'], ['result', 'Kaçının kabul edildiğini ve tıklandığını görün']],
      needs: ['Ziyaretçi sitenizde analitiği ve pazarlamayı kabul etmiş, tarayıcıda da bildirimlere izin vermiş olmalı.', 'Siteniz sepetleri ve siparişleri bildirmeli.', 'Her gönderimi siz başlatırsınız. Kendiliğinden tekrarlanmaz.'],
      by: {
        ecommerce: { wait: '2 gün', message: { channel: 'push', title: 'Sepetiniz duruyor', body: 'Safari Runner hâlâ içinde.', button: 'Sepeti açın' } },
        fashion: { wait: '3 gün', message: { channel: 'push', title: 'Hâlâ sepetinizde', body: 'Sıradaki serin akşam için Liman Kazak.', button: 'Sepeti açın' } },
        beauty: { wait: '2 gün', message: { channel: 'push', title: 'Bu akşamın ritüeli sepetinizde', body: 'Lavantalı Gece Kremi hâlâ orada.', button: 'Sepeti açın' } },
      },
    },
    second: {
      name: 'İkinci sipariş', title: 'İkinci siparişi isteyin.', text: 'İlk ürün kullanılmaya başladıktan sonra tek bir mesaj.',
      steps: [['start', 'Bir sipariş gelir'], ['wait', '{wait}'], ['check', 'Bu müşteriye WhatsApp gönderilebilir mi?'], ['send', 'Evetse WhatsApp, değilse e-posta'], ['end', 'Yeni sipariş gelirse biter']],
      needs: ['Mağazanız siparişleri API ile Messign’e gönderir.', template, channelConsent],
      by: {
        ecommerce: { wait: '14 gün', message: { channel: 'whatsapp', body: 'Merhaba Deniz, Safari Runner ile iki hafta oldu. Yanına yakışan koşu çorapları mağazada.', button: 'Çorapları inceleyin' } },
        fashion: { wait: '21 gün', message: { channel: 'whatsapp', body: 'Merhaba Deniz, Liman Kazak ile aynı iplikten bir atkımız var.', button: 'Atkıyı inceleyin' } },
        beauty: { wait: '10 gün', message: { channel: 'whatsapp', body: 'Merhaba Deniz, Lavantalı Vücut Kremi gece kreminizle iyi gider.', button: 'Vücut kremini inceleyin' } },
      },
    },
    reorder: {
      name: 'Yenileme zamanı', title: 'Yenisine ihtiyaç duymadan yazın.', text: 'Ürününüzün aşağı yukarı ne kadar dayandığını bilirsiniz. Beklemeyi ona göre ayarlayın.',
      steps: [['start', '{product} içeren bir sipariş'], ['wait', '{wait}'], ['send', 'E-posta: yenileme zamanı'], ['end', 'Yeni sipariş gelirse biter']],
      needs: ['Gün sayısını siz belirlersiniz. Messign bir ürünün ne zaman biteceğini tahmin etmez.', 'Mağazanız her siparişte ürünü de gönderir.', emailConsent],
      by: {
        ecommerce: { wait: '180 gün', message: { channel: 'email', subject: 'Ayakkabılarınız ne durumda?', headline: 'Yeni bir çift zamanı mı?', body: 'Safari Runner’ınızı alalı yaklaşık altı ay oldu.', button: 'Ayakkabıyı inceleyin' } },
        fashion: { wait: '300 gün', message: { channel: 'email', subject: 'Yeniden kazak havası', headline: 'Serin akşamlar geri geldi.', body: 'Geçen sezon Liman Kazak almıştınız. Yeni renkleri burada.', button: 'Renkleri inceleyin' } },
        beauty: { wait: '45 gün', message: { channel: 'email', subject: 'Kavanozunuz azalıyor mu?', headline: 'Yeni kavanoza hazır mısınız?', body: 'Lavantalı Gece Kremi’ni yaklaşık altı hafta önce almıştınız.', button: 'Yeniden sipariş verin' } },
      },
    },
    winback: {
      name: 'Sessizleşenler', title: 'Sessizleşen müşterilere yazın.', text: 'Bir segment düzenli aralıklarla kontrol edilir. Koşula uyan herkes tek bir e-posta alır.',
      steps: [['start', '30 günde bir, belirlediğiniz saatte'], ['audience', 'Daha önce sipariş vermiş, son {wait} içinde vermemiş olanlar'], ['send', 'E-posta: o zamandan beri yeni olanlar'], ['end', 'Her müşteri bunu bir kez alır']],
      needs: [orders, emailConsent],
      by: {
        ecommerce: { wait: '90 gün', message: { channel: 'email', subject: 'Son koşunuzdan beri yeni', headline: 'Denenecek yeni bir ayakkabı var.', body: 'Safari Runner son siparişinizden sonra geldi.', button: 'Ayakkabıyı inceleyin' } },
        fashion: { wait: '180 gün', message: { channel: 'email', subject: 'Siz yokken yeni bir sezon başladı', headline: 'Trikolar yenilendi.', body: 'Bu sezonu Liman Kazak açıyor.', button: 'Sezonu inceleyin' } },
        beauty: { wait: '90 gün', message: { channel: 'email', subject: 'Görüşmeyeli bir süre oldu', headline: 'Akşamınız yeniden sakinleşebilir.', body: 'Lavantalı Gece Kremi bıraktığınız yerde bekliyor.', button: 'Kremi inceleyin' } },
      },
    },
    date: {
      name: 'Özel gün', title: 'Günü hatırlayın.', text: 'Doğum günü veya yıl dönümü; yılda bir kez, birkaç gün önceden.',
      steps: [['start', 'Müşteri kaydındaki bir tarihten {wait} önce'], ['send', 'E-posta: o güne özel bir şey'], ['end', 'Gelecek yıl yeniden gelir']],
      needs: ['Tarih müşterinin kaydında olmalı.', emailConsent],
      by: {
        ecommerce: { wait: '7 gün', message: { channel: 'email', subject: 'Doğum gününüz yaklaşıyor', headline: 'Doğum günü koşusuna var mısınız?', body: 'Gününüz haftaya. Sizin için birkaç parça seçtik.', button: 'Göz atın' } },
        fashion: { wait: '10 gün', message: { channel: 'email', subject: 'Doğum gününüz için bir şey', headline: 'O gün yeni bir şey giyin.', body: 'Doğum gününüz yaklaşıyor. Biz olsak bunları giyerdik.', button: 'Göz atın' } },
        beauty: { wait: '7 gün', message: { channel: 'email', subject: 'Doğum gününüz için sakin bir saat', headline: 'Bir akşamı kendinize ayırın.', body: 'Doğum gününüz haftaya. Akşam Seti güzel bir başlangıç.', button: 'Seti inceleyin' } },
      },
    },
  },
  own: {
    exit: {
      name: 'Ayrılmadan önce', title: 'Gitmeden önce bir teklif sunun.', text: 'Ziyaretçi ayrılmak üzereyken kodunuzu gösteren bir pop-up.',
      steps: [['start', 'Fare sayfanın üstünden dışarı çıkar'], ['audience', 'Yeni ziyaretçiler'], ['show', 'Kodunuzla bir pop-up'], ['limit', 'Ziyaret başına bir kez']],
      needs: ['Bu an yalnızca bilgisayarda vardır. Telefonda sayfada geçen süreyi veya kaydırmayı kullanın.', 'Kodu mağazanız kabul etmeli. Messign kodu gösterir.', siteLive],
      message: { channel: 'popup', format: 'modal', coupon: true, headline: 'Koşup gitmeden önce.', body: 'İlk çiftiniz bu kodla yüzde on daha uygun.', button: 'Kodu kullanın' },
    },
    first: {
      name: 'İlk bakış', title: 'Önce sadık müşterileri alın.', text: 'Sezon açılmadan, birden çok kez alışveriş yapmış olanlara tek bir e-posta.',
      steps: [['audience', 'Son bir yılda üç veya daha fazla sipariş'], ['check', 'Pazarlama e-postasını kabul etmiş'], ['send', 'Erken erişim bağlantılı bir e-posta'], ['result', 'Siparişleri karşılaştırmak için bir grubu ayırın']],
      needs: ['O gün siz başlatırsınız. E-posta kampanyası ileri bir saate ayarlanamaz.', orders],
      message: { channel: 'email', subject: 'İlk siz görüyorsunuz', headline: 'Yeni sezon, bir gün önce.', body: 'Uzun zamandır bizimlesiniz. Liman Kazak herkesten önce karşınızda.', button: 'Sezonu inceleyin' },
    },
    size: {
      name: 'Bedeniniz geldi', title: 'Bedeni gelince haber verin.', text: 'Bunu isteyen kişiye tek bir mesaj.',
      steps: [['start', 'Mağazanız bildirir: bu müşterinin bedeni geldi'], ['check', 'Bu müşteriye WhatsApp gönderilebilir mi?'], ['send', 'Evetse WhatsApp, değilse e-posta'], ['end', 'Tek mesaj, sonra biter']],
      needs: ['Kimin hangi bedeni beklediğini mağazanız tutar ve olayı gönderir.', template, channelConsent],
      message: { channel: 'whatsapp', body: 'Merhaba Deniz, Liman Kazak’ın M bedeni yeniden stokta.', button: 'Kazağı inceleyin' },
    },
    launch: {
      name: 'Lansman hafta sonu', title: 'Gezindikleri yerde duyurun.', text: 'Triko sayfalarında, yalnızca lansman sürerken görünen bir pop-up.',
      steps: [['start', 'Bir triko sayfası açılır'], ['show', 'Kenardan açılan bir pop-up'], ['limit', 'Cumadan pazara kadar, kapatana bir daha gösterilmez']],
      needs: [siteLive, 'Sayfaları, tarihleri ve sınırı uygulamada siz belirlersiniz.'],
      message: { channel: 'popup', format: 'slide', headline: 'Trikolar geldi.', body: 'Liman Kazak ile başlayın.', button: 'Sezonu inceleyin' },
    },
    care: {
      name: 'Teslimattan sonra', title: 'Kargodan sonra da faydalı olun.', text: 'Bakım önerisi, teslimattan birkaç gün sonra, tam gerektiğinde.',
      steps: [['start', 'Mağazanız teslimatı bildirir'], ['wait', '3 gün'], ['send', 'E-posta: triko nasıl yıkanır'], ['end', 'Tek e-posta, sonra biter']],
      needs: ['Mağazanız teslimatı bir olay olarak gönderir.', emailConsent],
      message: { channel: 'email', subject: 'Kazağınız yıllarca sizinle kalsın', headline: 'Soğuk yıkayın, sererek kurutun.', body: 'Üç dakikalık bakım Liman Kazak’ın formunu korur.', button: 'Bakım rehberini okuyun' },
    },
    next: {
      name: 'Sıradaki adım', title: 'Yanına yakışanı önerin.', text: 'Bu ürünü alanlar için seçtiğiniz bir ürün hakkında tek bir e-posta.',
      steps: [['start', 'Gece kremi içeren bir sipariş'], ['wait', '7 gün'], ['send', 'E-posta: seçtiğiniz ürün'], ['end', 'Yeni sipariş gelirse biter']],
      needs: ['Ürünü siz seçersiniz. Messign ürün önermez.', 'Mağazanız her siparişte ürünü de gönderir.', emailConsent],
      message: { channel: 'email', subject: 'Gece kreminizin yanına', headline: 'Sakin bir adım daha.', body: 'Lavantalı Vücut Kremi, gece kreminizle aynı kokuyu taşır.', button: 'Vücut kremini inceleyin' },
    },
    hello: {
      name: 'İlk ziyaret', title: 'İlk ziyarette merhaba deyin.', text: 'Sizi henüz tanımayan biri için kısa bir karşılama.',
      steps: [['start', 'Sayfada 10 saniye'], ['audience', 'Yeni ziyaretçiler'], ['show', 'Kodunuzla bir karşılama pop-up’ı'], ['limit', 'Ziyaret başına bir kez']],
      needs: ['Kodu mağazanız kabul etmeli. Messign kodu gösterir.', 'Form eklerseniz gelen yanıt bir aday müşteri kaydıdır. Pazarlama e-postası izni değildir.', siteLive],
      message: { channel: 'popup', format: 'modal', coupon: true, headline: 'İlk sakin akşamınız.', body: 'İlk gece kreminizde yüzde on indirim.', button: 'Kremi inceleyin' },
    },
  },
};
