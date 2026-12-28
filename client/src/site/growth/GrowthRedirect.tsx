import { Navigate, useLocation } from 'react-router-dom';
import { GROWTH_LOCALES } from './locales';

/** /growth, /en/growth and /tr/growth held the homepage while it was reviewed. Those addresses now open the homepage. */
export function GrowthRedirect(): JSX.Element {
  const { pathname, search, hash } = useLocation();
  const segment = new URLSearchParams(search).get('lang') ?? pathname.split('/')[1];
  const entry = GROWTH_LOCALES.find((item) => item.segment === segment) ?? GROWTH_LOCALES[0]!;
  return <Navigate to={`/${entry.segment}/${hash}`} replace />;
}
