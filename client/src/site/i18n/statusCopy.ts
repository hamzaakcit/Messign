/**
 * Copy for the moments before a locale's catalog is in: loading, a failed load, and the retry. It is bundled with the shell,
 * not with the catalog, because it is needed exactly when the catalog is not yet available. It is short and separate from
 * the page copy. Each language is awaiting native-language review (docs/public-site/localization/README.md §8).
 */
export interface StatusCopy {
  /** The selector's label, so the language choice stays usable while a page is loading. */
  readonly language: string;
  readonly loading: string;
  readonly failedTitle: string;
  readonly failedText: string;
  readonly retry: string;
}

export const STATUS_COPY: Readonly<Record<string, StatusCopy>> = {
  en: {
    language: 'Language',
    loading: 'Loading this page…',
    failedTitle: 'This page could not load.',
    failedText: 'Check your connection, then try again.',
    retry: 'Try again',
  },
  tr: {
    language: 'Dil',
    loading: 'Sayfa yükleniyor…',
    failedTitle: 'Bu sayfa yüklenemedi.',
    failedText: 'Bağlantınızı kontrol edin, ardından yeniden deneyin.',
    retry: 'Yeniden dene',
  },
  ar: {
    language: 'اللغة',
    loading: 'جارٍ تحميل الصفحة…',
    failedTitle: 'تعذّر تحميل هذه الصفحة.',
    failedText: 'تحقّق من الاتصال، ثم أعد المحاولة.',
    retry: 'إعادة المحاولة',
  },
  es: {
    language: 'Idioma',
    loading: 'Cargando la página…',
    failedTitle: 'No se pudo cargar esta página.',
    failedText: 'Compruebe su conexión y vuelva a intentarlo.',
    retry: 'Intentar de nuevo',
  },
  de: {
    language: 'Sprache',
    loading: 'Seite wird geladen…',
    failedTitle: 'Diese Seite konnte nicht geladen werden.',
    failedText: 'Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.',
    retry: 'Erneut versuchen',
  },
  'pt-BR': {
    language: 'Idioma',
    loading: 'Carregando a página…',
    failedTitle: 'Não foi possível carregar esta página.',
    failedText: 'Verifique a sua conexão e tente novamente.',
    retry: 'Tentar novamente',
  },
  fr: {
    language: 'Langue',
    loading: 'Chargement de la page…',
    failedTitle: 'Cette page n’a pas pu être chargée.',
    failedText: 'Vérifiez votre connexion, puis réessayez.',
    retry: 'Réessayer',
  },
};

export function statusCopyFor(localeId: string): StatusCopy {
  return STATUS_COPY[localeId] ?? STATUS_COPY.en!;
}
