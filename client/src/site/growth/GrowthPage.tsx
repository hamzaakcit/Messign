import { useCatalog, useLocale } from '../i18n/LocaleContext';
import { useSiteMeta } from '../ui';
import { PreviewPage } from './PreviewPage';
import { Canvas } from '../design-gallery/growth-canvas/Canvas';
import { Engage } from '../design-gallery/growth-canvas/Engage';
import { Experience } from '../design-gallery/growth-canvas/Experience';
import { Global } from '../design-gallery/growth-canvas/Global';
import { Lucy } from '../design-gallery/growth-canvas/Lucy';
import { Solutions } from '../design-gallery/growth-canvas/Solutions';
import { growthCopy } from '../design-gallery/growth-canvas/copy';
import { refinementCopy } from '../design-gallery/growth-canvas/refinementCopy';

/**
 * The Growth Canvas homepage, served at /, /en/ and /tr/. The other published languages keep HomePage.
 */
export function GrowthPage({ isAuthenticated }: { isAuthenticated: boolean }): JSX.Element {
  return <PreviewPage name="home" isAuthenticated={isAuthenticated}><GrowthHome /></PreviewPage>;
}

function GrowthHome(): JSX.Element {
  const locale = useLocale();
  const lang = locale.id === 'tr' ? 'tr' : 'en';
  const copy = growthCopy[lang];
  const labels = refinementCopy[lang];

  const meta = useCatalog().home.meta;
  useSiteMeta(meta.title, meta.description);

  return <>
    <Canvas copy={copy} labels={labels.hero} />
    {/* Sections of the earlier homepage that other public pages still link to. */}
    <span id="workflow" />
    <span id="engage-cinema" />
    <Engage copy={copy} labels={labels.engage} locale={locale.id} apiLabels={labels.global} />
    <Lucy copy={copy} labels={labels.lucy} />
    <Experience copy={copy} labels={labels} />
    <Global copy={copy} labels={labels.global} />
    <Solutions copy={copy} />
  </>;
}
