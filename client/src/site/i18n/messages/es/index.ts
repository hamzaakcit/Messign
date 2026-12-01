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
 * Catálogo español completo del sitio público, en español neutro para un público B2B. Sus claves coinciden exactamente con
 * las del catálogo inglés; TypeScript lo comprueba mediante el tipo SiteCatalog. Estado de la traducción: pendiente de
 * revisión lingüística nativa (docs/public-site/localization/README.md §8).
 */
export const esCatalog: SiteCatalog = {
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
