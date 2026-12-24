import { useEffect } from 'react';
import { useLocale } from '../i18n/LocaleContext';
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
 * Growth Canvas homepage, served at /growth, /en/growth and /tr/growth for review. The homepage at / is unchanged.
 */
export function GrowthPage(): JSX.Element {
  return <PreviewPage name="growth"><GrowthHome /></PreviewPage>;
}

function GrowthHome(): JSX.Element {
  const locale = useLocale();
  const lang = locale.id === 'tr' ? 'tr' : 'en';
  const copy = growthCopy[lang];
  const labels = refinementCopy[lang];

  useEffect(() => {
    document.title = copy.title;
  }, [copy.title]);

  return <>
    <Canvas copy={copy} labels={labels.hero} />
    <Engage copy={copy} labels={labels.engage} locale={locale.id} apiLabels={labels.global} />
    <Lucy copy={copy} labels={labels.lucy} />
    <Experience copy={copy} labels={labels} />
    <Global copy={copy} labels={labels.global} />
    <Solutions copy={copy} />
  </>;
}
