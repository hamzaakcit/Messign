import { SmsMarketing } from '../design-gallery/growth-canvas/product/SmsMarketing';
import { PreviewPage } from './PreviewPage';

/** The SMS Marketing page, served at /products/sms, /en/products/sms and /tr/products/sms for review. */
export function SmsPage(): JSX.Element {
  return <PreviewPage name="products/sms"><SmsMarketing /></PreviewPage>;
}
