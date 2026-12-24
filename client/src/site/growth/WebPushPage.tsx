import { WebPush } from '../design-gallery/growth-canvas/product/WebPush';
import { PreviewPage } from './PreviewPage';

/** The Web Push page, served at /products/web-push, /en/products/web-push and /tr/products/web-push for review. */
export function WebPushPage(): JSX.Element {
  return <PreviewPage name="products/web-push"><WebPush /></PreviewPage>;
}
