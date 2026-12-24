import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { CompanyPage } from '../CompanyPage';
import { ContactPage } from '../ContactPage';
import { DevelopersPage } from '../DevelopersPage';
import { EngagePage } from '../EngagePage';
import { HomePage } from '../HomePage';
import { InfrastructurePage } from '../InfrastructurePage';
import { SiteNotFound } from '../NotFoundPage';
import { SiteShell } from '../SiteShell';
import { SolutionContent } from '../SolutionPage';
import { OverviewPage } from './OverviewPage';
import { PUBLIC_CONTENT } from './registry';
import { publicResponse } from './request';

const EXISTING_VIEWS = {
  home: HomePage,
  engage: EngagePage,
  developers: DevelopersPage,
  company: CompanyPage,
  contact: ContactPage,
  infrastructure: InfrastructurePage,
};

function ReleasePage() {
  const { pathname, search, hash } = useLocation();
  const decision = publicResponse(pathname);
  if (decision.kind === 'redirect') {
    const [destination, fragment] = decision.location.split('#');
    return <Navigate to={`${destination}${search}${fragment ? `#${fragment}` : hash}`} replace />;
  }
  if (decision.kind !== 'page') return <SiteNotFound />;
  const page = PUBLIC_CONTENT[decision.id];
  if (page.status !== 'page') throw new Error(`Missing public view for ${decision.id}`);
  const { view } = page;
  if (typeof view === 'string') {
    const View = EXISTING_VIEWS[view];
    return <View />;
  }
  if ('solution' in view) return <SolutionContent slug={view.solution} />;
  return <OverviewPage id={view.overview} />;
}

/** Browser and build-time HTML use the same public tree. The workspace router remains separate. */
export function PublicReleaseRoutes({ isAuthenticated = false }: { isAuthenticated?: boolean }) {
  return (
    <Routes>
      <Route element={<SiteShell isAuthenticated={isAuthenticated} />}>
        <Route path="*" element={<ReleasePage />} />
      </Route>
    </Routes>
  );
}
