import type { SiteCatalog } from '../en';
import { approvalPreview } from './approval';
import { chrome } from './chrome';
import { company } from './company';
import { contact } from './contact';
import { developers } from './developers';
import { engage } from './engage';
import { home } from './home';
import { infrastructure } from './infrastructure';
import { localeUi } from './localeUi';
import { notFound } from './notFound';
import { solutions } from './solutions';

/**
 * Türkçe genel sitenin tam kataloğu. Anahtarlar İngilizce kataloğun anahtarlarıyla birebir aynıdır; TypeScript bunu
 * SiteCatalog tipiyle denetler. Çeviri durumu: yerel dil incelemesi bekliyor (docs/public-site/localization/README.md §8).
 */
export const trCatalog: SiteCatalog = {
  chrome,
  home,
  approvalPreview: approvalPreview,
  engage,
  developers,
  company,
  contact,
  infrastructure,
  solutions,
  notFound,
  localeUi,
};
