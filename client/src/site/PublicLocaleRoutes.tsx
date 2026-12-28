import { cloneElement } from 'react';
import { Route } from 'react-router-dom';
import { LOCALE_REGISTRY, publishedLocales, type LocaleEntry } from './i18n/locales';
import { LOCALIZABLE_SECTIONS } from './i18n/paths';
import { LocaleUnavailablePage } from './i18n/LocaleUnavailable';
import { CompanyPage } from './CompanyPage';
import { ContactPage } from './ContactPage';
import { DevelopersPage } from './DevelopersPage';
import { EngagePage } from './EngagePage';
import { HomePage } from './HomePage';
import { InfrastructurePage } from './InfrastructurePage';
import { SiteNotFound } from './NotFoundPage';
import { SolutionPage } from './SolutionPage';

/**
 * The public pages, once, for every published locale. A new published locale gets every page from this list by adding its
 * registry entry. Its routes are never written by hand. The unprefixed addresses are kept in App.tsx for the legacy paths.
 */
function publicPageRoutes(): JSX.Element[] {
  return [
    <Route key="home" index element={<HomePage />} />,
    <Route key="engage" path="engage" element={<EngagePage />} />,
    <Route key="infrastructure" path="infrastructure" element={<InfrastructurePage />} />,
    <Route key="solutions" path="solutions/:slug" element={<SolutionPage />} />,
    <Route key="developers" path="developers" element={<DevelopersPage />} />,
    <Route key="company" path="company" element={<CompanyPage />} />,
    <Route key="contact" path="contact" element={<ContactPage />} />,
    <Route key="not-found" path="not-found" element={<SiteNotFound />} />,
    <Route key="unknown" path="*" element={<SiteNotFound />} />,
  ];
}

/**
 * One route group per published locale: `/<segment>` and everything under it, rendered by the same page list. A locale in
 * `homeElsewhere` has its homepage routed by App.tsx, outside this shell.
 */
export function publicLocaleRoutes(
  registry: readonly LocaleEntry[] = LOCALE_REGISTRY,
  homeElsewhere: readonly LocaleEntry[] = [],
): JSX.Element[] {
  return publishedLocales(registry).map((entry) => {
    if (!homeElsewhere.some((other) => other.id === entry.id)) {
      return <Route key={`locale-${entry.id}`} path={`/${entry.segment}`}>{publicPageRoutes()}</Route>;
    }
    // No "/<segment>" route of its own here: it would match the homepage's address first and render an empty page.
    return (
      <Route key={`locale-${entry.id}`}>
        {publicPageRoutes()
          .filter((route) => !route.props.index)
          .map((route) => cloneElement(route, { path: `/${entry.segment}/${route.props.path}` }))}
      </Route>
    );
  });
}

/**
 * Reserved locales: a planned segment shows the unavailable page only under public sections (`/tr/`, `/tr/engage`,
 * `/tr/solutions/...`). Any other path under a reserved segment, such as `/tr/dashboard`, is not a public page and falls
 * through to the workspace catch-all, exactly as an unknown path does.
 */
export function unavailableLocaleRoutes(registry: readonly LocaleEntry[] = LOCALE_REGISTRY): JSX.Element[] {
  return registry
    .filter((entry) => entry.status === 'planned')
    .flatMap((entry) => {
      const routes = [<Route key={`${entry.id}-root`} path={`/${entry.segment}`} element={<LocaleUnavailablePage />} />];
      for (const section of LOCALIZABLE_SECTIONS) {
        routes.push(
          <Route key={`${entry.id}-${section}`} path={`/${entry.segment}/${section}`} element={<LocaleUnavailablePage />} />,
          <Route key={`${entry.id}-${section}-all`} path={`/${entry.segment}/${section}/*`} element={<LocaleUnavailablePage />} />,
        );
      }
      return routes;
    });
}
