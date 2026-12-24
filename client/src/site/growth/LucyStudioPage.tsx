import { LucyStudio } from '../design-gallery/growth-canvas/LucyStudio';
import { PreviewPage } from './PreviewPage';

/** The Lucy Studio page, served at /lucy-studio, /en/lucy-studio and /tr/lucy-studio for review. */
export function LucyStudioPage(): JSX.Element {
  return <PreviewPage name="lucy-studio"><LucyStudio /></PreviewPage>;
}
