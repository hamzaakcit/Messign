import { LOCALE_REGISTRY, type LocaleEntry } from '../i18n/locales';

/** The languages the Growth Canvas homepage is written in. English is first and is the default. */
export const GROWTH_LOCALES: readonly LocaleEntry[] = ['en', 'tr'].map((id) => LOCALE_REGISTRY.find((entry) => entry.id === id)!);
