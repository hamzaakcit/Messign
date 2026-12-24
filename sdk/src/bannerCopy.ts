/**
 * Every string the consent bar and preferences center show, in one catalog.
 * The tenant's own policy text is not here: it is shown as the tenant wrote it.
 *
 * English is the default and the reference. The Turkish entries say the same
 * thing as the English ones, category by category; neither makes a legal or
 * compliance claim.
 *
 * TODO(native review): the Turkish text has not been read by a native speaker
 * yet. "Gerekli" (needed) is used for Essential rather than "Zorunlu"
 * (mandatory), because a visitor can turn it off.
 */

import type { ConsentCategory } from './cache.js';

export const BANNER_LOCALES = ['en', 'tr'] as const;
export type BannerLocale = (typeof BANNER_LOCALES)[number];

export type Decision = 'granted' | 'denied' | 'withdrawn' | 'unset';

export interface BannerCopy {
  acceptAll: string;
  rejectOptional: string;
  openPreferences: string;
  barLabel: string;
  /** Followed by the product name, which is never translated. */
  badgePrefix: string;
  storageBlocked: string;
  dismiss: string;
  preferencesTitle: string;
  closePreferences: string;
  policyVersion: (version: number) => string;
  categories: Record<ConsentCategory, { title: string; purpose: string }>;
  currently: Record<Decision, string>;
  essentialNote: string;
  cancel: string;
  save: string;
  manageTitle: string;
  withdrawExplain: string;
  withdraw: string;
  saving: string;
  saved: string;
  nothingSavedBar: string;
  notSaved: string;
  preferencesSaved: string;
  nothingSavedPreferences: string;
  withdrawPending: string;
  withdrawDone: string;
  withdrawFailed: string;
}

export const BANNER_COPY: Record<BannerLocale, BannerCopy> = {
  en: {
    acceptAll: 'Accept all',
    rejectOptional: 'Reject non-essential',
    openPreferences: 'Preferences',
    barLabel: 'Privacy choices',
    badgePrefix: 'Consent management by ',
    storageBlocked: 'This browser is blocking the storage this site needs to remember a privacy choice, so nothing can be saved here.',
    dismiss: 'Dismiss',
    preferencesTitle: 'Privacy preferences',
    closePreferences: 'Close preferences',
    policyVersion: (version) => `Published policy, version ${version}.`,
    categories: {
      essential: {
        title: 'Essential',
        purpose: 'Required to remember your choice on this site and, if you are recognized as a visitor, to keep that identifier in this browser.',
      },
      analytics: {
        title: 'Analytics',
        purpose: 'Measures how this website is used.',
      },
      personalization: {
        title: 'Personalization',
        purpose: 'Remembers on-site preferences that are not required to store a visitor identifier.',
      },
      website_marketing: {
        title: 'Website marketing',
        purpose: 'Allows marketing on this website for this browser. Separate from consent to be contacted by email, SMS, calls, or WhatsApp.',
      },
    },
    currently: {
      granted: '(currently granted)',
      denied: '(currently denied)',
      withdrawn: '(currently withdrawn)',
      unset: '(currently unset)',
    },
    essentialNote: 'Saving any choice requires Essential, so your browser has somewhere to remember it. Unchecking Essential means nothing here can be remembered, and you will be asked again.',
    cancel: 'Close without saving',
    save: 'Save preferences',
    manageTitle: 'Manage storage',
    withdrawExplain: 'Withdrawing removes the anonymous identifier this browser was given and asks again next time.',
    withdraw: 'Withdraw essential storage',
    saving: 'Saving…',
    saved: 'Saved.',
    nothingSavedBar: 'Nothing was saved. Your browser will ask again next time.',
    notSaved: 'This could not be saved yet. You can try again.',
    preferencesSaved: 'Preferences saved.',
    nothingSavedPreferences: 'Nothing was saved. This will be asked again next time.',
    withdrawPending: 'Withdrawal pending…',
    withdrawDone: 'Withdrawal completed. This will be asked again.',
    withdrawFailed: 'Withdrawal did not complete. You can try again.',
  },
  tr: {
    acceptAll: 'Tümünü kabul et',
    rejectOptional: 'Gerekli olmayanları reddet',
    openPreferences: 'Tercihler',
    barLabel: 'Gizlilik seçimleri',
    badgePrefix: 'İzin yönetimi: ',
    storageBlocked: 'Bu tarayıcı, sitenin gizlilik seçiminizi hatırlamak için ihtiyaç duyduğu depolamayı engelliyor. Bu nedenle burada hiçbir şey kaydedilemez.',
    dismiss: 'Kapat',
    preferencesTitle: 'Gizlilik tercihleri',
    closePreferences: 'Tercihleri kapat',
    policyVersion: (version) => `Yayımlanan politika, sürüm ${version}.`,
    categories: {
      essential: {
        title: 'Gerekli',
        purpose: 'Bu sitedeki seçiminizi hatırlamak ve ziyaretçi olarak tanınıyorsanız ilgili tanımlayıcıyı bu tarayıcıda tutmak için gereklidir.',
      },
      analytics: {
        title: 'Analitik',
        purpose: 'Bu web sitesinin nasıl kullanıldığını ölçer.',
      },
      personalization: {
        title: 'Kişiselleştirme',
        purpose: 'Ziyaretçi tanımlayıcısını saklamak için gerekli olmayan site içi tercihleri hatırlar.',
      },
      website_marketing: {
        title: 'Web sitesi pazarlaması',
        purpose: 'Bu tarayıcı için bu web sitesinde pazarlamaya izin verir. E-posta, SMS, arama veya WhatsApp ile sizinle iletişim kurulmasına ilişkin izinden ayrıdır.',
      },
    },
    currently: {
      granted: '(şu anda izin verildi)',
      denied: '(şu anda reddedildi)',
      withdrawn: '(şu anda geri alındı)',
      unset: '(şu anda seçilmedi)',
    },
    essentialNote: 'Herhangi bir seçimin kaydedilmesi için Gerekli kategorisi işaretli olmalıdır; tarayıcınız seçiminizi ancak böyle hatırlayabilir. Gerekli kategorisinin işaretini kaldırırsanız burada hiçbir şey hatırlanamaz ve size yeniden sorulur.',
    cancel: 'Kaydetmeden kapat',
    save: 'Tercihleri kaydet',
    manageTitle: 'Depolamayı yönet',
    withdrawExplain: 'İzni geri almak, bu tarayıcıya verilen anonim tanımlayıcıyı kaldırır ve bir sonraki sefer size yeniden sorulur.',
    withdraw: 'Gerekli depolama iznini geri al',
    saving: 'Kaydediliyor…',
    saved: 'Kaydedildi.',
    nothingSavedBar: 'Hiçbir şey kaydedilmedi. Tarayıcınız bir sonraki sefer yeniden soracak.',
    notSaved: 'Bu henüz kaydedilemedi. Yeniden deneyebilirsiniz.',
    preferencesSaved: 'Tercihler kaydedildi.',
    nothingSavedPreferences: 'Hiçbir şey kaydedilmedi. Bir sonraki sefer yeniden sorulacak.',
    withdrawPending: 'İzin geri alınıyor…',
    withdrawDone: 'İzin geri alındı. Yeniden sorulacak.',
    withdrawFailed: 'İzin geri alınamadı. Yeniden deneyebilirsiniz.',
  },
};
