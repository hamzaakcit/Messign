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
 * Catálogo completo em português do Brasil do site público, em registro profissional (você) para um público B2B. Suas chaves
 * correspondem exatamente às do catálogo em inglês; o TypeScript verifica isso pelo tipo SiteCatalog. Estado da tradução: ainda não
 * revisado por um falante nativo (docs/public-site/localization/README.md §8).
 */
export const ptBRCatalog: SiteCatalog = {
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
