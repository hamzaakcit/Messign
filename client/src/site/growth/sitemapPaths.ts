import { experiencePaths } from './experiencePaths';
import { productPages } from './previewLinks';
import { solutionPaths } from './solutionPaths';

/** The Growth Canvas pages after the homepage, as the sitemap lists them: after the language, in English and Turkish only. */
export const GROWTH_SITEMAP_PATHS: readonly string[] = [
  'lucy-studio',
  ...Array.from(new Set(Object.values(productPages)), (slug) => `products/${slug}`),
  ...experiencePaths,
  ...solutionPaths,
];
