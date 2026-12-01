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
 * Catalogue français complet du site public, en français professionnel destiné à un public B2B. Ses clés correspondent
 * exactement à celles du catalogue anglais ; TypeScript le vérifie grâce au type SiteCatalog. État de la traduction : en
 * attente de relecture par un locuteur natif (docs/public-site/localization/README.md §8).
 */
export const frCatalog: SiteCatalog = {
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
