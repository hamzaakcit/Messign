import { OnSiteMarketing } from '../design-gallery/growth-canvas/product/OnSiteMarketing';
import { PreviewPage } from './PreviewPage';

/** The On-site Marketing page, served at /products/on-site-marketing, with its /en and /tr addresses, for review. */
export function OnSitePage(): JSX.Element {
  return <PreviewPage name="products/on-site-marketing"><OnSiteMarketing /></PreviewPage>;
}
