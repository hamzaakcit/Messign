# Messign Engage · Instagram Reels üretim planı

3 Aralık 2026 · Kalite seviyeleri ve pilot planı

## Ürün kararı

Kullanıcı `/marketing` içindeki Reel panelinde onaylı bir ürün görseli, hareket stili ve kalite seviyesi seçer. Oluşturmadan önce süreyi, üretilecek aday sayısını ve toplam model maliyetini görür. **Stüdyo** varsayılan seçimdir. **Hızlı** fikir denemeleri içindir. **Sinematik**, iki çekimden kurgulanan kampanya işidir. İş arka planda tamamlanır. Kullanıcı önizler, bir çekimi yeniden üretebilir, MP4 indirir ve onaylı sürümü ayrı bir eylemle Instagram’da yayınlar.

Entegrasyon **Fal Queue API**. Başlangıç planında Hızlı için **Veo 3.1 Fast**, Stüdyo ve Sinematik için **Veo 3.1** kullanılır. **Kling 4.0** kalite testindeki premium adaydır. Fal, Kling 4.0 için API şeması yayımlıyor. Fal’in başka bir sayfasında API erişimi için eski bir erken erişim açıklaması da duruyor. Aynı hesaptan bir ücretli API denemesi, çıktı dosyası ve fiyat kaydı görülünce aday sayılır. Kling 3.0 Pro, aynı brief’lerde ekonomik kalite referansı olarak ölçülür. [Fal Kling 4.0 API](https://fal.ai/models/kling/v4/image-to-video/api) · [Fal Kling 4.0 genel sayfası](https://fal.ai/kling-4) · [Fal Veo 3.1](https://fal.ai/models/fal-ai/veo3.1)

## Kullanıcıya gösterilecek kalite seviyeleri

| Seviye | Kullanıcının aldığı çıktı | İlk sürümdeki üretim yöntemi | Model maliyeti örneği |
| --- | --- | --- | ---: |
| Hızlı | Bir adet 6 saniyelik dikey aday | Veo 3.1 Fast, bir onaylı başlangıç karesi, 1080p | $0,60 |
| **Stüdyo · Önerilen** | Bir adet 8 saniyelik dikey ürün klibi | Veo 3.1 1080p. Uygun çekimlerde kontrol edilmiş başlangıç ve bitiş kareleri. Marka yazıları ve ürün katmanı kompozisyonda eklenir | $1,60 |
| Sinematik | 12 saniyelik, iki çekimli Reel. Her çekim için iki aday | Veo 3.1 veya karşılaştırmayı kazanan Kling 4.0 ile ayrı ayrı 6 saniyelik çekimler. İki adaydan biri seçilir. Seçilen çekimler, marka kartı ve ritimle birleştirilir | Veo ile $4,80. Kling 4.0 ile $5,64 |

Örnek fiyatlar Veo’da ses kapalı, Kling 4.0’da SDR 1080p çıkış tarifesini esas alır. Kling 4.0 tahmini yalnızca görsel girdilerle geçerlidir. Kling 4.0 Stüdyo için seçilirse 8 saniye $1,88 tutar. Üretilip elenen başarılı adaylar da maliyete dahildir. Yeni deneme, depolama ve render giderleri ayrı kalemlerdir. Operatör fiyat tablosu her profil için tam süre ve aday sayısını kullanır. Arayüzde seçim ile onay arasındaki fiyat değişirse son fiyat tekrar gösterilir. [Veo Fast tarifesi](https://fal.ai/models/fal-ai/veo3.1/fast/image-to-video) · [Veo tarifesi](https://fal.ai/models/fal-ai/veo3.1) · [Kling 4.0 tarifesi](https://fal.ai/models/kling/v4/image-to-video)

Instagram çıktısı tüm profillerde **1080×1920, 9:16, H.264 MP4**. Kalite farkı planlanmış hareket, referans kontrolü, ürün koruma, aday seçimi ve kurgudan gelir. Yerel 4K kaynak üretiminin farkı iki eşlenik testle ölçülür. İndirilebilir bir 4K master seçeneği, dosya boyutu ve maliyetiyle beraber ancak kalite denemesi desteklerse açılır. 1080p kaynak büyütülerek native 4K etiketi verilmez. [Meta Reels medya özellikleri](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api?entity=request-23987686-44282184-4e45-416a-97df-37f581b8679b) · [Veo 3.1 kaynak çözünürlükleri](https://fal.ai/models/fal-ai/veo3.1)

## Reel paneli ve yaratıcı kontrol

1. **Ürünü seç.** Onaylı ürün fotoğrafı veya mevcut dikey storyboard kapağı görünür. Kullanıcı kadrajı kontrol eder. Alternatif ürün açısı varsa ikinci görsel ekleyebilir. İki çekimli akışta her çekim kendi başlangıç karesine bağlanır.
2. **Hareketi seç.** Üç başlangıç seçeneği sunulur: yavaş yaklaşma, detaydan ürünü açma, arka planda yumuşak hareket. Çekim başına kamera yönü, ürün hareketi ve sabit kalacak öğeler tanımlanır. Serbest metin isteğe bağlıdır. Mevcut storyboard, hazır çekim ve hook önerisi verir.
3. **Kaliteyi seç.** Kartlarda çözünürlük, süre, çekim ve aday sayısı ile toplam tahmini tutar görünür. Stüdyo ve Sinematikte **Ürün görünümünü koru** varsayılan olarak seçilir. Kullanıcı üretim başlamadan önce hangi öğelerin orijinal görselden korunacağını görebilir.
4. **Adayı seç ve düzenle.** Sinematikte her çekimin iki adayı yan yana oynatılır. Kullanıcı yalnızca sorunlu çekim için yeniden üretim isteyebilir. Başlık, logo, fiyat ve CTA değişiklikleri mevcut çekimleri kullanarak yeni MP4 hazırlar. Bu düzenleme yeni Fal çağrısı gerektirmez. İlk pilot sessiz çalışır veya organizasyonun kullanım hakkı olan bir ses dosyası kullanır.
5. **Onayla ve indir veya yayınla.** Telefon boyutunda önizlemede Reel kadrajı ve arayüz öğelerinin kaplayabileceği alan görünür. Onay video sürümüne ve caption’a bağlıdır. Yeniden düzenleme yeni onay gerektirir.

## Ürün doğruluğu ve kurgu

| Ürün tipi | Önerilen çekim | Korunacak detay |
| --- | --- | --- |
| Kitapyurdu · Kitap | Hafif ışık hareketi ve yaklaşma. Sinematikte doku detayı → tam kapak ve CTA | Başlık, yazar, kapak görseli ve yayınevi logosu. Kritik çekimde orijinal kapak katmanı kilitlenir |
| Lilyana · Buket | Doğal ışık ve çok hafif arka plan hareketi. Sinematikte çiçek detayı → tam buket | Buketin silüeti, ana renkler, çiçek türü ve paket görünümü |
| Parlak ambalaj · Ürün testi | Kontrollü yansıma ve yaklaşma | Etiket, ürün geometrisi ve logo. Yansıma değişebilir, ambalaj şekli sabit kalır |

Ürün kilidi, segmentasyonu veya kullanıcı tarafından sağlanan alfa katmanını kullanarak orijinal görseli sahneye yerleştirir. Kamera hareketi, bu katmanın doğru konumda kalabildiği basit pan/zoom ile sınırlandırılır. Bu yöntem için güvenilir maske bulunamazsa korumalı çekim, orijinal görselle düz katman animasyonu olarak hazırlanır. Hareketli buket veya perspektif değişen ürün çekimlerinde referans karelerle generatif sürüm ayrı önizlenir ve insan kontrolünden geçer. Marka rengi, Türkçe karakterler, fiyat ve CTA doğrulanmış veriden kompozisyona eklenir. [Veo ilk ve son kare API’si](https://fal.ai/models/fal-ai/veo3.1/first-last-frame-to-video/api)

## Model karşılaştırması ve kalite eşiği

Dört brief ve test varlıkları RV-01 karşılaştırma paketinde hazır.

Dört brief kullanılır. Kitap kapağı, yansımalı ambalaj, sabit buket ve hareketli buket. Tek çekim testlerinde girdi, hareket tarifi, oran ve süre her model için aynıdır. Hızlı profil için tek, premium adaylar için iki sonuç hazırlanır. Mümkün olduğunda değerlendirme ekranı model adını gizler. Kompozisyon etkisini ölçmek için aynı seçilmiş çekimin ham ve markalı sürümü ayrı izlenir.

| Deneme | Başarılı çıktı sayısı | Liste maliyeti |
| --- | ---: | ---: |
| 4 brief × 1 × 6 sn Veo Fast 1080p | 4 | $2,40 |
| 4 brief × 2 × 6 sn Kling 3.0 Pro | 8 | $5,38 |
| 4 brief × 2 × 6 sn Veo 3.1 1080p | 8 | $9,60 |
| 4 brief × 2 × 6 sn Kling 4.0 1080p, hesap erişimine bağlı | 8 | $11,28 |
| 2 eşlenik çekim × 6 sn Veo 3.1 4K | 2 | $4,80 |
| 2 bitmiş Sinematik örneği × 2 çekim × 2 aday × 6 sn | 8 çekim | $9,60–$11,28 |

Genişletilmiş test planı **yaklaşık $43,06–$44,74** model maliyeti ve **$50 önerilen tavan** ile hazırlanır. Kling 4.0 API erişimi reddedilirse o test kaldırılır. Pilot organizasyon maliyet sınırı ayrıca ayarlanır. Bir fiyat çelişkisinde ücretli üretimden önce gerçek hesap fiyatı doğrulanır. [Kling 3.0 Pro tarifesi](https://fal.ai/models/fal-ai/kling-video/v3/pro/image-to-video) · [Fal fiyatlandırma](https://fal.ai/docs/documentation/model-apis/pricing)

| Puan | Ölçülen özellik | Ağırlık |
| --- | --- | ---: |
| Ürün doğruluğu | Logo, yazı, renk, şekil, buket görünümü | 35 |
| Zaman içinde tutarlılık | Titreme, üründe erime veya parça değişimi, temiz başlangıç ve bitiş | 25 |
| Kamera ve ışık | Hareket niyeti, ışık tutarlılığı, doğal hız | 20 |
| Mobil okunabilirlik | Kadraj, güvenli alan, marka metni ve CTA | 10 |
| Kurgu ve marka | Geçiş, ritim, renk ve bitiş kartı | 10 |

**Önerilen pilot eşiği** Stüdyo için 85/100, Sinematik için 90/100. Uygulanabilen her kategoride ürün kontrolü geçmelidir. Başlık, etiket veya ürün formu bozulduysa genel puan yüksek olsa da klip reddedilir. Stüdyo adayı iki ürün ailesinde de en az bir kullanılabilir klip vermeli ve sekiz denemeden en az altısı eşiği geçmelidir. Sinematik açılış için kitap ve buketin onaylı iki-çekimli örneği gerekir. Kararda ayrıca ilk üretimde kabul, kabul edilen video başına maliyet ve iş süresinin medyanı tutulur. Bunlar pilot ölçütleridir. Sekiz örnekten üretim geneli performans garantisi çıkarılmaz.

Fiyatlar sağlayıcının liste tarifesidir ve değişebilir. Kling hesabında referans `elements` kullanılmaz. Dört brief × iki çekim × üç model, toplam 24 video ve yaklaşık **$21,79** model maliyeti. Pilot için önerilen sınırlar karşılaştırmada $25, pilot organizasyon başına ayda $25 ve aynı anda bir aktif üretim işi. Bekleme süresi ve işlenen çıktı ayrıca ölçülür. Depolama, render ve trafik giderleri bu rakamlara dahil değildir.

## Repodaki başlangıç noktası

- [`InstagramStudio`](../../client/src/pages/marketing/components/instagram/InstagramStudio.tsx) `reel_cover` için kapak ve storyboard gösteriyor. [`reelStoryboard`](../../server/src/services/marketing/workflows/reelStoryboard.ts) üç ila altı çekim ve metin verisi tutuyor. İlk sürüm için bir çekim fikri seçilir ve çıktı aynı taslağa bağlanır.
- [`instagramAdapter`](../../server/src/services/marketing/publishing/adapters/instagramAdapter.ts) `image_url` ile görsel konteyneri oluşturuyor. Kaynak kod Graph `v19.0` kullanıyor ve eski görsel akışının ortam değişkenlerine geri dönüşü var. Meta, `v19.0` için destek bitişini 21 Mayıs 2026 olarak listeliyor. Reel için kullanılan Graph sürümü ve hesap izinleri test hesabında doğrulanır. [Meta Graph sürümleri](https://developers.facebook.com/docs/graph-api/changelog/versions/)
- [`tenantGuard`](../../server/src/middleware/tenantGuard.ts) müşteri organizasyonlarının erişimini `/api/auth`, `/api/engage` ve `/api/health` ile sınırlandırıyor. Yeni Reel servisi `server/src/engage`, paneli `client/src/engage` altında geliştirilir. `/marketing` paneli bu özelliği normal giriş noktasından açar. Pilot organizasyon, kimlik doğrulamalı yükleme veya kendi kapsamındaki ürüne bağlı varlık seçimiyle görsel sağlar.

## Uygulama sırası

| İş paketi | Teslimat | Bitirme ölçütü |
| --- | --- | --- |
| RV-01 · Model karşılaştırması | Anahtar erişimi, dört standart brief, kör puanlama ve iki kontrollü kompozisyon | Kazanan model, örnekler, maliyet ve kabul oranı kaydedilir. Eşiği geçemeyen profil yayın pilotuna açılmaz |
| RV-02 · Üretim servisi | Fal Queue, kalıcı proje/çekim/aday iş kayıtları, fiyat sürümü, maliyet rezervasyonu ve çıktı depolaması | Çift tıklama tek iş ve rezervasyon oluşturur. Yeniden başlatma işi sürdürür. Bütçe aşımı, eksik anahtar ve yabancı varlık sağlayıcı çağrısından önce reddedilir |
| RV-03A · Hızlı ve Stüdyo paneli | Referans, hareket, kalite seçimi, tahmini tutar, durum, önizleme ve indirme | Hızlı ve Stüdyo aynı panelden ayrı parametrelerle üretime gider. Uygulama yeniden açıldığında iş durumu görünür |
| RV-03B · Kompozisyon ve Sinematik | Ürün koruma, marka katmanları, iki çekim ve aday seçimi ile FFmpeg çıktısı | Bir çekimin tekrarı diğer çekimi ve önceki adayı kaybettirmez. Marka metni düzenlemesi Fal çağırmaz. H.264 MP4 mobilde oynar. Son sürüm onaya bağlanır |
| RV-04 · Meta Reels | Organizasyona özel profesyonel hesap bağlantısı. Açık yayın onayından sonra erişim süreli HTTPS video URL’si ile `REELS` konteyneri, durum `FINISHED` olduğunda `media_publish`, ardından permalink | Mock zinciri geçer. Messign test hesabında tek Reel olarak görünür. Eksik izin, belirsiz yanıt, süresi dolan konteyner ve tekrarlı istek senaryoları sınanır |
| RV-05 · Canlı pilot | CI, üretim build’leri ve deploy sonrası smoke. Önce Messign organizasyonunda üretim/indirme, sonra hesap bazında yayınlama izni | İlk onaylı Reel telefonda açılır. İşlem, harcama ve permalink gözlemlenir. Herhangi bir pilot müşteri açılışı kendi hesap bağlantısı ve onayıyla yapılır |

[Meta Reels yükleme ve yayınlama dokümanı](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api?entity=request-23987686-e2cfad80-45dd-4111-9ac4-9ae96b9d7ed0)

## Kalite ve canlı ortam kontrolleri

- **Karşılaştırma.** Kullanılabilir klipte ürün kimliği ve kritik detaylar korunur, hareket doğal görünür, dikey kadraj ürünü kesmez ve klipte yeni bir fiyat veya kampanya iddiası oluşmaz. Her denemede maliyet, kuyruk süresi ve kaç çekimden birinin seçildiği kaydedilir. Ürün bütünlüğü model çıktısına bakılarak onaylanır.
- **İş durumu ve tekrarlar.** Organizasyon, taslak, varlık sürümü ve istemci işlem anahtarı üzerinden tek işlem kaydı. Fal `request_id` ile durum uzlaştırılır. Gönderim yanıtı belirsiz kaldığında otomatik tekrar yerine iş incelemeye alınır ve bütçe rezervasyonu açık kalır. Donan işlerin zaman aşımı, başarısız işlerin maliyet uzlaştırması ve kontrollü kullanıcı tekrarı test edilir. [Fal Queue API](https://fal.ai/docs/api-reference/inference-api/queue/submit-path)
- **Profil sözleşmesi.** Sunucu profil revizyonu, sağlayıcı endpoint’i, fiyat, kaynak/çıktı çözünürlüğü, çekim süresi ve aday sayısını iş açılırken sabitler. Model, müşterinin ekranında seçilen kalite seviyesinden sunucu tarafında çözülür. Başarısız veya erişilemeyen modelde kullanıcıya yeni fiyat ve seçenek gösterilir. Aynı profil adı altında sessiz model değişimi yapılmaz. Tek çekim yeniden üretildiğinde yalnızca o çekime yeni rezervasyon açılır.
- **Varlıklar ve izinler.** Başlangıç görseli aynı organizasyonun yönetilen varlığı olur. Prompt ve referanslar kişisel veri içermez. Dosya boyutu, MIME ve medya özellikleri doğrulanır. Başarılı çıktı kısa ömürlü sağlayıcı URL’sinden organizasyon kapsamındaki özel nesne deposuna alınır. Kurulum yetkisi doğrulanırsa mevcut Supabase Storage altyapısı bu iş için ayrı bir özel bucket ile değerlendirilir. Meta için yalnızca onaylı çıktı, ingest süresini karşılayan ve oturum çerezi gerektirmeyen süreli HTTPS adresinden okunabilir. [Fal medya saklama dokümanı](https://fal.ai/docs/documentation/model-apis/media-expiration)
- **Yetki ve yayın kapısı.** Veriye `withTenantQuery` ve RLS ile erişilir. Fal ve Meta kimlik bilgileri organizasyona özel, sunucu tarafında ve şifreli tutulur. Yayın isteğinde ve dış çağrı öncesinde organizasyonun yayın izni, onaylı sürüm ve `SEND_MODE` kontrol edilir. Meta konteyner kimliği kaydedilir. Yayın isteğinin sonucu belirsizse konteyner durumu uzlaştırılmadan yeni konteyner açılmaz. Reel varlığı eksikken görsel gönderilecek bir Reel isteği kabul edilmez.
- **Sürüm koşulları.** Varsa şema değişikliği yeni bir ileri yönlü migration ile önce izole loopback Postgres’te sınanır. Canlı migration gerekiyorsa yetkili operatör release runbook üzerinden uygular. Tam test paketi, tenant izolasyonu, bütçe, mevcut görsel post regresyonu, mock fal/Meta e2e ve production build geçer. Railway ve Vercel deploy sağlığı kontrol edilir. Kill switch üretim ve Reel yayın izinlerini ayrı ayrı kapatabilir. [Release runbook](../runbooks/release-and-rollback.md)

İlk uygulama dilimi Hızlı ve Stüdyo üretim ile önizleme/indirmedir. Tasarlanan canlı pilot, Sinematik kabul örnekleri ve hesap izinleri doğrulandığında üç profili ve ayrı Reel yayın onayını kapsar. Türkçe seslendirme, 15–30 saniyelik kurgu ve kampanya takvimi mevcut pilotun dışında kalır.

## İlk uygulama dilimi · 4 Aralık 2026

Reel kapaklı Instagram taslaklarına Hızlı ve Stüdyo seçimi, üç hareket seçeneği, üretim durumu, önizleme ve indirme eklendi. İlk dilim bir sessiz klip üretir. Fal görüntüyü arka planda işler. Uygulama, panelden durum kontrolü yapıldığında sonuç dosyasını kendi özel deposuna kopyalar. Panel kapatılırsa işlem kaydı açılışta tekrar yüklenir.

Messign pilotu birleşik ürün yüzeyinde (`PRODUCT_SURFACE=all`) ve `ENGAGE_REELS_ENABLED=true` ile açılır. Bayrağı açmadan önce yetkili operatörün `156_engage_reel_videos.sql` ve `157_engage_extended_reels.sql` migrasyonlarını uygulaması ve özel `engage-reel-videos` Supabase bucket’ını hazırlaması gerekir. Organizasyonun yöneticisi paneldeki Fal ayarlarına kendi API anahtarını ve aylık USD sınırını kaydeder. Kapak, organizasyona ait mevcut Marketing görsel deposundan seçilir. Bütçe hesabı profil fiyat tahminini ayırır ve sonucu belirsiz isteklerin bedelini inceleme için tutar.

Bu dilimi uygulama içinden gerçek Fal çağrısı ve gerçek PostgreSQL geçişiyle doğrulamak ayrı bir pilot adımıdır. Bağımsız arka plan sonuç toplama, Sinematik kurgu, konuşmalı üretim ve Meta yayını sonraki dilimlerdedir.

## Tek çekimde 15 ve 30 saniye · 4 Aralık 2026

Reel paneline Kling 4.0 ile iki tek çekim seçeneği eklendi. 1080p SDR için 15 saniye tahmini $3,53 ve 30 saniye $7,05. Hızlı ve Stüdyo’nun Veo profilleri 6 ve 8 saniye kalır. Kling için sunucu, sağlayıcıya ücretli çağrı yapmadan önce organizasyona ait kapağın 9:16 oranında olduğunu doğrular. Uzun klip de aynı bütçe, sıra ve özel depolama akışını kullanır. Şema genişletmesi `157_engage_extended_reels.sql` dosyasındadır. [Kling 4.0 API ve fiyat](https://fal.ai/models/kling/v4/image-to-video)
