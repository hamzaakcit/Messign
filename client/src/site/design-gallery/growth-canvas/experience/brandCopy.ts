import type { ColourKey, LogoProblem, Tone } from './brand';
import type { SampleId } from './samples';

type Voice = { subject: string; headline: string; body: string; button: string };

const en = {
  open: 'Use your own brand',
  showing: 'Now showing: {brand}',
  yours: 'your brand',
  /** Stands for the name while there is only a logo. */
  unnamed: 'Your brand',
  text: 'All of this stays in this tab. Your logo is not uploaded, and no brand is set up in Messign. Pictures and products stay the sample’s.',
  name: 'Brand name',
  colours: { main: 'Main colour', second: 'Second colour' } satisfies Record<ColourKey, string>,
  colourHints: { main: 'Buttons, and the circle on a post.', second: 'Behind your name in the email, and behind words on pictures.' } satisfies Record<ColourKey, string>,
  code: '{colour}, as a code',
  codeProblem: 'Use a code like #1747CC. Until then the last colour stays off.',
  tone: 'Tone',
  tones: { idea: 'As in the idea', direct: 'Short and direct', warm: 'Warm' } satisfies Record<Tone, string>,
  toneHint: 'Switches between texts we wrote in advance. Nothing is generated.',
  toneKept: 'You changed this idea’s words, so they stay as you wrote them.',
  logo: 'Logo',
  choose: 'Choose a logo',
  replace: 'Choose another logo',
  remove: 'Remove the logo',
  logoHint: 'PNG, JPEG, WebP or SVG, up to 2 MB.',
  problems: {
    type: 'This file is not a PNG, JPEG, WebP or SVG picture.',
    size: 'This file is larger than 2 MB.',
    broken: 'This picture cannot be opened. Try another file.',
  } satisfies Record<LogoProblem, string>,
  preview: 'Your brand, small',
  clear: 'Back to the sample brand',
  cleared: 'The sample brand is back.',
  wasReset: 'The sample’s words and layout are back. Your brand stays.',
  start: 'Or start with your own brand',
  voices: {
    ritual: {
      direct: { subject: 'New: Lavender Night Cream', headline: 'A night cream with lavender.', body: 'One jar, for the last step of the day. Now in the shop.', button: 'See the cream' },
      warm: { subject: 'Something for your evenings', headline: 'You have done enough today.', body: 'Take a minute for yourself. We made Lavender Night Cream for exactly that.', button: 'Take a look' },
    },
    night: {
      direct: { subject: '10% off, tonight only', headline: '10% off until midnight.', body: 'Lavender Night Cream is ten percent less tonight. The offer ends at midnight.', button: 'Get 10% off' },
      warm: { subject: 'Be kind to yourself tonight', headline: 'Treat yourself tonight.', body: 'Your night cream is ten percent less until midnight. You have earned it.', button: 'Treat yourself' },
    },
    runner: {
      direct: { subject: 'New: the Safari Runner', headline: 'The Safari Runner is here.', body: 'A new shoe for the run before work. See it today.', button: 'See the shoe' },
      warm: { subject: 'Good morning, runner', headline: 'See you out there.', body: 'Those early runs are yours. We made the Safari Runner to keep you company.', button: 'Meet the shoe' },
    },
    knit: {
      direct: { subject: 'New: the Harbour Sweater', headline: 'The Harbour Sweater is here.', body: 'A ribbed sweater in oatmeal. The first of our new season.', button: 'See the sweater' },
      warm: { subject: 'For when it gets cooler', headline: 'Stay out a little longer.', body: 'Evenings are getting cooler. We knitted the Harbour Sweater for those.', button: 'Try it on' },
    },
  } satisfies Record<SampleId, Record<Exclude<Tone, 'idea'>, Voice>>,
};
export type BrandCopy = typeof en;

const tr: BrandCopy = {
  open: 'Kendi markanızı kullanın',
  showing: 'Şu an gösterilen: {brand}',
  yours: 'sizin markanız',
  unnamed: 'Markanız',
  text: 'Bunların hepsi bu sekmede kalır. Logonuz yüklenmez ve Messign’de bir marka oluşturulmaz. Görseller ve ürünler örnektekilerdir.',
  name: 'Marka adı',
  colours: { main: 'Ana renk', second: 'İkinci renk' },
  colourHints: { main: 'Düğmeler ve gönderideki daire.', second: 'E-postada adınızın, görsellerde yazının arkası.' },
  code: '{colour}, kod olarak',
  codeProblem: '#1747CC gibi bir kod yazın. O zamana kadar bu renk uygulanmaz.',
  tone: 'Ton',
  tones: { idea: 'Fikirdeki gibi', direct: 'Kısa ve doğrudan', warm: 'Sıcak' },
  toneHint: 'Önceden yazdığımız metinler arasında geçiş yapar. Hiçbir şey üretilmez.',
  toneKept: 'Bu fikrin metnini değiştirdiniz; yazdığınız gibi kalır.',
  logo: 'Logo',
  choose: 'Logo seçin',
  replace: 'Başka bir logo seçin',
  remove: 'Logoyu kaldırın',
  logoHint: 'PNG, JPEG, WebP veya SVG; en fazla 2 MB.',
  problems: {
    type: 'Bu dosya PNG, JPEG, WebP veya SVG biçiminde bir görsel değil.',
    size: 'Bu dosya 2 MB’tan büyük.',
    broken: 'Bu görsel açılamıyor. Başka bir dosya deneyin.',
  },
  preview: 'Markanızın küçük bir örneği',
  clear: 'Örnek markaya dönün',
  cleared: 'Örnek marka geri geldi.',
  wasReset: 'Örneğin metni ve düzeni geri geldi. Markanız duruyor.',
  start: 'Veya kendi markanızla başlayın',
  voices: {
    ritual: {
      direct: { subject: 'Yeni: Lavantalı Gece Kremi', headline: 'Lavantalı bir gece kremi.', body: 'Günün son adımı için tek bir kavanoz. Artık mağazada.', button: 'Kremi inceleyin' },
      warm: { subject: 'Akşamlarınız için', headline: 'Bugün yeterince yoruldunuz.', body: 'Kendinize bir dakika ayırın. Lavantalı Gece Kremi’ni tam da bunun için hazırladık.', button: 'Göz atın' },
    },
    night: {
      direct: { subject: '%10 indirim, yalnızca bu akşam', headline: 'Gece yarısına kadar %10 indirim.', body: 'Lavantalı Gece Kremi bu akşam yüzde on daha uygun. Teklif gece yarısı bitiyor.', button: '%10 indirimi alın' },
      warm: { subject: 'Bu akşam kendinize iyi davranın', headline: 'Bu akşam kendinizi şımartın.', body: 'Gece kreminiz gece yarısına kadar yüzde on daha uygun. Bunu hak ettiniz.', button: 'Kendinizi şımartın' },
    },
    runner: {
      direct: { subject: 'Yeni: Safari Runner', headline: 'Safari Runner geldi.', body: 'İşten önceki koşu için yeni bir ayakkabı. Bugün inceleyin.', button: 'Ayakkabıyı inceleyin' },
      warm: { subject: 'Günaydın, koşucu', headline: 'Yolda görüşürüz.', body: 'O erken koşular sizin. Safari Runner’ı size eşlik etsin diye hazırladık.', button: 'Ayakkabıyla tanışın' },
    },
    knit: {
      direct: { subject: 'Yeni: Liman Kazak', headline: 'Liman Kazak geldi.', body: 'Yulaf renginde, fitilli bir kazak. Yeni sezonun ilk parçası.', button: 'Kazağı inceleyin' },
      warm: { subject: 'Hava serinlerken', headline: 'Biraz daha dışarıda kalın.', body: 'Akşamlar serinliyor. Liman Kazak’ı o akşamlar için ördük.', button: 'Kazağa bakın' },
    },
  },
};

export const brandCopy = { en, tr };
