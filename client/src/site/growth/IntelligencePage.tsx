import { CustomerIntelligence } from '../design-gallery/growth-canvas/product/CustomerIntelligence';
import { PreviewPage } from './PreviewPage';

/** The Customer Intelligence page, served at /products/customer-intelligence, with its /en and /tr addresses, for review. */
export function IntelligencePage(): JSX.Element {
  return <PreviewPage name="products/customer-intelligence"><CustomerIntelligence /></PreviewPage>;
}
