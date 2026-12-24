import { CustomerJourneys } from '../design-gallery/growth-canvas/product/CustomerJourneys';
import { PreviewPage } from './PreviewPage';

/** The Customer Journeys page, served at /products/customer-journeys, with its /en and /tr addresses, for review. */
export function JourneysPage(): JSX.Element {
  return <PreviewPage name="products/customer-journeys"><CustomerJourneys /></PreviewPage>;
}
