import { WhatsappMarketing } from '../design-gallery/growth-canvas/product/WhatsappMarketing';
import { PreviewPage } from './PreviewPage';

/** The WhatsApp Business page, served at /products/whatsapp, /en/products/whatsapp and /tr/products/whatsapp for review. */
export function WhatsappPage(): JSX.Element {
  return <PreviewPage name="products/whatsapp"><WhatsappMarketing /></PreviewPage>;
}
