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
 * The complete English public catalog, the source for every other locale. Each feature is a separate file, so a page's
 * copy can be read, reviewed and translated on its own. A new locale's catalog must have exactly this shape (checked by
 * the type of SiteCatalog and by the coverage test).
 */
export const enCatalog = {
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

export type SiteCatalog = typeof enCatalog;
