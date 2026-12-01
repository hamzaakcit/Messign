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
 * Vollständiger deutscher Katalog der öffentlichen Website, in förmlichem Deutsch (Sie) für ein B2B-Publikum. Seine Schlüssel
 * entsprechen genau denen des englischen Katalogs; TypeScript prüft das über den Typ SiteCatalog. Stand der Übersetzung: noch
 * ohne Prüfung durch eine Muttersprachlerin bzw. einen Muttersprachler (docs/public-site/localization/README.md §8).
 */
export const deCatalog: SiteCatalog = {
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
