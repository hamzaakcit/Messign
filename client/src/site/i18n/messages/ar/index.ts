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
 * الكتالوج العربي الكامل للموقع العام، بالعربية الفصحى المعاصرة. مفاتيحه مطابقة تماماً لمفاتيح الكتالوج الإنجليزي؛ ويتحقق
 * TypeScript من ذلك عبر النوع SiteCatalog. حالة الترجمة: بانتظار المراجعة اللغوية من متحدث أصلي (docs/public-site/localization/README.md §8).
 */
export const arCatalog: SiteCatalog = {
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
