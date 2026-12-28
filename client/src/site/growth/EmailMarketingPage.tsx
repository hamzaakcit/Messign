import { EmailMarketing } from '../design-gallery/growth-canvas/product/EmailMarketing';
import { PreviewPage } from './PreviewPage';

/** The Email Marketing page, served at /products/email, /en/products/email and /tr/products/email for review. */
export function EmailMarketingPage(): JSX.Element {
  return <PreviewPage name="products/email"><EmailMarketing /></PreviewPage>;
}
