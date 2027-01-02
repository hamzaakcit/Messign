import { lazy, Suspense, useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AppShell } from '@/components/layout';
import { useAuthStore } from '@/stores/authStore';
import { pageAfterSignIn } from '@/lib/afterSignIn';
import { connectSocket } from '@/lib/socket';
import { NotificationSocketSubscriber } from '@/components/notifications/NotificationSocketSubscriber';
import { AdminGuard } from '@/admin/AdminGuard';
import { ReimbursementProvider } from '@/contexts/ReimbursementContext';
import { LoginPage } from '@/pages/LoginPage';
import { SignUpPage } from '@/pages/SignUpPage';
import { UnsubscribePage } from '@/engage/UnsubscribePage';
import { MessignOnSite } from '@/site/MessignOnSite';
import { SiteShell } from '@/site/SiteShell';
import { EngagePage } from '@/site/EngagePage';
import { InfrastructurePage } from '@/site/InfrastructurePage';
import { DevelopersPage } from '@/site/DevelopersPage';
import { CompanyPage } from '@/site/CompanyPage';
import { ContactPage } from '@/site/ContactPage';
import { SolutionPage } from '@/site/SolutionPage';
import { SiteNotFound } from '@/site/NotFoundPage';
import { publicLocaleRoutes, unavailableLocaleRoutes } from '@/site/PublicLocaleRoutes';
import { LOCALE_REGISTRY } from '@/site/i18n/locales';
import { experiencePaths } from '@/site/growth/experiencePaths';
import { solutionPaths } from '@/site/growth/solutionPaths';
import { GROWTH_LOCALES } from '@/site/growth/locales';
import { skipsDevLoginScreen } from '@/site/paths';
import { PublicReleaseRoutes } from '@/site/release/PublicReleaseRoutes';
import { RELEASE_ENABLED, publicResponse } from '@/site/release/request';
import { ForcePasswordChangePage } from '@/pages/ForcePasswordChangePage';
import { ENGAGE_HOME_PATH, isPathOnSurface, mountsFrozenModules } from '@/lib/productSurface';
import { useEffectiveSurface } from '@/lib/useEffectiveSurface';
import { SurfaceGate } from '@/engage/SurfaceGate';

const JoinPage = lazy(() => import('@/engage/JoinPage').then((m) => ({ default: m.JoinPage })));
const GrowthRedirect = lazy(() => import('@/site/growth/GrowthRedirect').then((m) => ({ default: m.GrowthRedirect })));
const GrowthPage = lazy(() => import('@/site/growth/GrowthPage').then((m) => ({ default: m.GrowthPage })));
const SolutionsPage = lazy(() => import('@/site/growth/SolutionsPage').then((m) => ({ default: m.SolutionsPage })));
const LucyStudioPage = lazy(() => import('@/site/growth/LucyStudioPage').then((m) => ({ default: m.LucyStudioPage })));
const EmailMarketingPage = lazy(() => import('@/site/growth/EmailMarketingPage').then((m) => ({ default: m.EmailMarketingPage })));
const WhatsappPage = lazy(() => import('@/site/growth/WhatsappPage').then((m) => ({ default: m.WhatsappPage })));
const SmsPage = lazy(() => import('@/site/growth/SmsPage').then((m) => ({ default: m.SmsPage })));
const WebPushPage = lazy(() => import('@/site/growth/WebPushPage').then((m) => ({ default: m.WebPushPage })));
const OnSitePage = lazy(() => import('@/site/growth/OnSitePage').then((m) => ({ default: m.OnSitePage })));
const JourneysPage = lazy(() => import('@/site/growth/JourneysPage').then((m) => ({ default: m.JourneysPage })));
const IntelligencePage = lazy(() => import('@/site/growth/IntelligencePage').then((m) => ({ default: m.IntelligencePage })));
const ExperiencePage = lazy(() => import('@/site/growth/ExperiencePage').then((m) => ({ default: m.ExperiencePage })));

const AdminLayout = lazy(() => import('@/admin/layouts/AdminLayout').then(m => ({ default: m.AdminLayout })));
const AdminDashboard = lazy(() => import('@/admin/pages/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const EmployeeManagement = lazy(() => import('@/admin/pages/EmployeeManagement').then(m => ({ default: m.EmployeeManagement })));
const DepartmentManagement = lazy(() => import('@/admin/pages/DepartmentManagement').then(m => ({ default: m.DepartmentManagement })));
const RolePermissions = lazy(() => import('@/admin/pages/RolePermissions').then(m => ({ default: m.RolePermissions })));
const XPAchievements = lazy(() => import('@/admin/pages/XPAchievements').then(m => ({ default: m.XPAchievements })));
const Analytics = lazy(() => import('@/admin/pages/Analytics').then(m => ({ default: m.Analytics })));
const Settings = lazy(() => import('@/admin/pages/Settings').then(m => ({ default: m.Settings })));
const AuditLogs = lazy(() => import('@/admin/pages/AuditLogs').then(m => ({ default: m.AuditLogs })));
const BulkImport = lazy(() => import('@/admin/pages/BulkImport').then(m => ({ default: m.BulkImport })));
const EmployeeForm = lazy(() => import('@/admin/pages/EmployeeForm').then(m => ({ default: m.EmployeeForm })));
const ReimbursementAdmin = lazy(() => import('@/admin/pages/ReimbursementAdmin').then(m => ({ default: m.ReimbursementAdmin })));
const ReimbursementSettings = lazy(() => import('@/admin/pages/ReimbursementSettings').then(m => ({ default: m.ReimbursementSettings })));
const InvoicesAdmin = lazy(() => import('@/admin/pages/InvoicesAdmin').then(m => ({ default: m.InvoicesAdmin })));
const SecurityManagementPage = lazy(() => import('@/admin/pages/SecurityManagementPage').then(m => ({ default: m.SecurityManagementPage })));
const ProjectsAdminPage = lazy(() => import('@/admin/pages/ProjectsAdminPage').then(m => ({ default: m.ProjectsAdminPage })));
const KnowledgeDocumentsAdmin = lazy(() => import('@/admin/pages/knowledge/KnowledgeDocumentsAdmin').then(m => ({ default: m.KnowledgeDocumentsAdmin })));
const KnowledgeCategoriesAdmin = lazy(() => import('@/admin/pages/knowledge/KnowledgeCategoriesAdmin').then(m => ({ default: m.KnowledgeCategoriesAdmin })));
const KnowledgeCollectionsAdmin = lazy(() => import('@/admin/pages/knowledge/KnowledgeCollectionsAdmin').then(m => ({ default: m.KnowledgeCollectionsAdmin })));
const KnowledgeFlagsAdmin = lazy(() => import('@/admin/pages/knowledge/KnowledgeFlagsAdmin').then(m => ({ default: m.KnowledgeFlagsAdmin })));
const KnowledgeComplianceAdmin = lazy(() => import('@/admin/pages/knowledge/KnowledgeComplianceAdmin').then(m => ({ default: m.KnowledgeComplianceAdmin })));
const KnowledgeAdminDashboard = lazy(() => import('@/admin/pages/knowledge/KnowledgeAdminDashboard').then(m => ({ default: m.KnowledgeAdminDashboard })));
const AdminKnowledgeRolesPage = lazy(() => import('@/admin/pages/knowledge/AdminKnowledgeRolesPage').then(m => ({ default: m.AdminKnowledgeRolesPage })));
const AdminTeamsPage = lazy(() => import('@/admin/pages/knowledge/AdminTeamsPage').then(m => ({ default: m.AdminTeamsPage })));
const AdminPendingReviewsPage = lazy(() => import('@/admin/pages/knowledge/AdminPendingReviewsPage').then(m => ({ default: m.AdminPendingReviewsPage })));
const AdminAuditLogPage = lazy(() => import('@/admin/pages/knowledge/AdminAuditLogPage').then(m => ({ default: m.AdminAuditLogPage })));
const AISettingsPage = lazy(() => import('@/admin/pages/AISettingsPage').then(m => ({ default: m.AISettingsPage })));

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuthStore();
  const location = useLocation();
  if (!isAuthenticated) return <Navigate to="/login" state={{ from: location }} replace />;
  return <>{children}</>;
}

function AuthGuard({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, mustChangePassword, user } = useAuthStore();
  const location = useLocation();

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  if (mustChangePassword && location.pathname !== '/force-password-change') {
    return <Navigate to="/force-password-change" state={{ from: location }} replace />;
  }
  return <>{children}</>;
}

/** Signed in already, or just now: on to the page that was asked for. */
function SignedIn() {
  return <Navigate to={pageAfterSignIn(useLocation())} replace />;
}

function MainApp() {
  // Which surface this session runs on is decided before any page is drawn (ADR-017).
  return <SurfaceGate><MainAppPages /></SurfaceGate>;
}

function MainAppPages() {
  const { user } = useAuthStore();
  const location = useLocation();
  const { pathname } = location;
  useEffectiveSurface(); // re-render if the session is narrowed to the engage surface

  /** AuthGuard should guarantee `user`; if not, recover instead of an infinite "Restoring session…". */
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!isPathOnSurface(pathname)) {
    return <Navigate to={ENGAGE_HOME_PATH} replace />;
  }

  // Reimbursements are a frozen Company-OS module; on engage there is nothing to load (callers read the context with ?.).
  if (!mountsFrozenModules()) return <AppShell />;

  return (
    <ReimbursementProvider>
      <AppShell />
    </ReimbursementProvider>
  );
}

/** Local dev only: skips the login screen by signing in with the seeded demo account automatically. */
const DEV_AUTOLOGIN_EMAIL = 'alex.chen@messign.com';
const DEV_AUTOLOGIN_PASSWORD = 'test123';

function App() {
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  /**
   * Use auth store `_hasHydrated` (set in onRehydrateStorage for both success AND failure).
   * Relying only on `persist.hasHydrated()` breaks when rehydrate rejects — middleware never flips
   * that flag and `onFinishHydration` never runs, so the UI stuck on "Loading…".
   */
  const authRehydrated = useAuthStore((s) => s._hasHydrated);
  const [hydrationFallback, setHydrationFallback] = useState(false);
  const [devAutoLoginAttempted, setDevAutoLoginAttempted] = useState(!import.meta.env.DEV);

  useEffect(() => {
    if (authRehydrated) return;
    const failSafe = window.setTimeout(() => {
      if (!useAuthStore.getState()._hasHydrated) {
        console.warn('[App] Auth hydration callback did not run; unlocking shell (check persist middleware).');
        useAuthStore.setState({ _hasHydrated: true });
        setHydrationFallback(true);
      }
    }, 2500);
    return () => window.clearTimeout(failSafe);
  }, [authRehydrated]);

  const appReady = authRehydrated || hydrationFallback;

  // Dev convenience: sign in as the seeded demo user. The login form stays up until that finishes.
  useEffect(() => {
    if (!appReady || !import.meta.env.DEV || devAutoLoginAttempted) return;
    if (isAuthenticated) {
      setDevAutoLoginAttempted(true);
      return;
    }
    useAuthStore
      .getState()
      .login(DEV_AUTOLOGIN_EMAIL, DEV_AUTOLOGIN_PASSWORD, true, true)
      .finally(() => setDevAutoLoginAttempted(true));
  }, [appReady, isAuthenticated, devAutoLoginAttempted]);

  // Connect socket for any authenticated user (main app or admin) so presence (online/offline) works. Must be before any early return to satisfy Rules of Hooks.
  useEffect(() => {
    if (user?.id) connectSocket(user.id);
  }, [user?.id]);

  const showLoginWhileDevSignsIn = import.meta.env.DEV && !devAutoLoginAttempted && !isAuthenticated;

  if (RELEASE_ENABLED && publicResponse(location.pathname).kind !== 'outside') {
    return <PublicReleaseRoutes isAuthenticated={isAuthenticated} />;
  }

  if (!appReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-app">
        <div className="text-app-muted">Loading…</div>
      </div>
    );
  }

  // At /login the router renders the same page itself. Showing a separate one here would replace it when the background
  // sign-in fails, and lose whatever was already typed.
  if (showLoginWhileDevSignsIn && location.pathname !== '/login' && !skipsDevLoginScreen(location.pathname)) {
    return <LoginPage />;
  }

  return (
    <>
      {user && <NotificationSocketSubscriber />}
      <MessignOnSite />
      <Routes>
        <Route element={<SiteShell isAuthenticated={isAuthenticated} />}>
          <Route path="/engage" element={<EngagePage />} />
          <Route path="/infrastructure" element={<InfrastructurePage />} />
          <Route path="/solutions/:slug" element={<SolutionPage />} />
          <Route path="/developers" element={<DevelopersPage />} />
          <Route path="/company" element={<CompanyPage />} />
          <Route path="/contact" element={<ContactPage />} />
          {/* Public not-found: the public address spaces. Workspace paths are not listed here. */}
          <Route path="/not-found" element={<SiteNotFound />} />
          <Route path="/engage/*" element={<SiteNotFound />} />
          <Route path="/developers/*" element={<SiteNotFound />} />
          <Route path="/company/*" element={<SiteNotFound />} />
          <Route path="/contact/*" element={<SiteNotFound />} />
          <Route path="/infrastructure/*" element={<SiteNotFound />} />
          {/* Locale-aware addresses: one route group per published locale, and the reserved locales (see PublicLocaleRoutes.tsx). */}
          {publicLocaleRoutes(LOCALE_REGISTRY, GROWTH_LOCALES)}
          {unavailableLocaleRoutes(LOCALE_REGISTRY)}
        </Route>
        <Route path="/login" element={isAuthenticated ? <SignedIn /> : <LoginPage />} />
        <Route path="/signup" element={<SignUpPage />} />
        {['/growth', ...GROWTH_LOCALES.map((entry) => `/${entry.segment}/growth`)].map((path) =>
          <Route key={path} path={path} element={<Suspense fallback={null}><GrowthRedirect /></Suspense>} />)}
        {['/', ...GROWTH_LOCALES.map((entry) => `/${entry.segment}`)].map((path) =>
          <Route key={path} path={path} element={<Suspense fallback={null}><GrowthPage isAuthenticated={isAuthenticated} /></Suspense>} />)}
        {['/lucy-studio', ...GROWTH_LOCALES.map((entry) => `/${entry.segment}/lucy-studio`)].map((path) =>
          <Route key={path} path={path} element={<Suspense fallback={null}><LucyStudioPage /></Suspense>} />)}
        {['/products/email', ...GROWTH_LOCALES.map((entry) => `/${entry.segment}/products/email`)].map((path) =>
          <Route key={path} path={path} element={<Suspense fallback={null}><EmailMarketingPage /></Suspense>} />)}
        {['/products/whatsapp', ...GROWTH_LOCALES.map((entry) => `/${entry.segment}/products/whatsapp`)].map((path) =>
          <Route key={path} path={path} element={<Suspense fallback={null}><WhatsappPage /></Suspense>} />)}
        {['/products/sms', ...GROWTH_LOCALES.map((entry) => `/${entry.segment}/products/sms`)].map((path) =>
          <Route key={path} path={path} element={<Suspense fallback={null}><SmsPage /></Suspense>} />)}
        {['/products/web-push', ...GROWTH_LOCALES.map((entry) => `/${entry.segment}/products/web-push`)].map((path) =>
          <Route key={path} path={path} element={<Suspense fallback={null}><WebPushPage /></Suspense>} />)}
        {['/products/on-site-marketing', ...GROWTH_LOCALES.map((entry) => `/${entry.segment}/products/on-site-marketing`)].map((path) =>
          <Route key={path} path={path} element={<Suspense fallback={null}><OnSitePage /></Suspense>} />)}
        {['/products/customer-journeys', ...GROWTH_LOCALES.map((entry) => `/${entry.segment}/products/customer-journeys`)].map((path) =>
          <Route key={path} path={path} element={<Suspense fallback={null}><JourneysPage /></Suspense>} />)}
        {['/products/customer-intelligence', ...GROWTH_LOCALES.map((entry) => `/${entry.segment}/products/customer-intelligence`)].map((path) =>
          <Route key={path} path={path} element={<Suspense fallback={null}><IntelligencePage /></Suspense>} />)}
        {experiencePaths.flatMap((page) => [`/${page}`, ...GROWTH_LOCALES.map((entry) => `/${entry.segment}/${page}`)]).map((path) =>
          <Route key={path} path={path} element={<Suspense fallback={null}><ExperiencePage /></Suspense>} />)}
        {solutionPaths.flatMap((page) => [`/${page}`, ...GROWTH_LOCALES.map((entry) => `/${entry.segment}/${page}`)]).map((path) =>
          <Route key={path} path={path} element={<Suspense fallback={null}><SolutionsPage /></Suspense>} />)}
        {/* Public, no sign-in: the signed token in the link is the credential (engage unsubscribe, WP-13). */}
        <Route path="/u/:token" element={<UnsubscribePage />} />
        {/* Public too: the secret of an invitation stands behind the # of its address (LW-10, ADR-069). */}
        <Route path="/join" element={<Suspense fallback={null}><JoinPage /></Suspense>} />
        <Route path="/force-password-change" element={<RequireAuth><ForcePasswordChangePage /></RequireAuth>} />
        <Route path="/approvals" element={<Navigate to="/admin/reimbursements" replace />} />
        <Route path="/notifications" element={<AuthGuard><Navigate to="/dashboard" replace /></AuthGuard>} />
        <Route path="/notifications/*" element={<AuthGuard><Navigate to="/dashboard" replace /></AuthGuard>} />
        <Route path="/admin" element={<AdminGuard />}>
          <Route element={<Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-app"><div className="text-app-muted">Loading admin...</div></div>}><AdminLayout /></Suspense>}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboard />} />
            <Route path="security" element={<SecurityManagementPage />} />
            <Route path="employees" element={<EmployeeManagement />} />
            <Route path="employees/new" element={<EmployeeForm />} />
            <Route path="employees/:id" element={<EmployeeForm />} />
            <Route path="departments" element={<DepartmentManagement />} />
            <Route path="roles" element={<RolePermissions />} />
            <Route path="xp-achievements" element={<XPAchievements />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="settings" element={<Settings />} />
            <Route path="reimbursements" element={<ReimbursementAdmin />} />
            <Route path="reimbursements/settings" element={<ReimbursementSettings />} />
            <Route path="invoices" element={<InvoicesAdmin />} />
            <Route path="audit" element={<AuditLogs />} />
            <Route path="import" element={<BulkImport />} />
            <Route path="projects" element={<ProjectsAdminPage />} />
            <Route path="talent-heatmap" element={<Navigate to="projects?tab=talent-heatmap" replace />} />
            <Route path="knowledge/documents" element={<KnowledgeDocumentsAdmin />} />
            <Route path="knowledge/categories" element={<KnowledgeCategoriesAdmin />} />
            <Route path="knowledge/collections" element={<KnowledgeCollectionsAdmin />} />
            <Route path="knowledge/flags" element={<KnowledgeFlagsAdmin />} />
            <Route path="knowledge/compliance" element={<KnowledgeComplianceAdmin />} />
            <Route path="knowledge/dashboard" element={<KnowledgeAdminDashboard />} />
            <Route path="knowledge/roles" element={<AdminKnowledgeRolesPage />} />
            <Route path="knowledge/teams" element={<AdminTeamsPage />} />
            <Route path="knowledge/reviews" element={<AdminPendingReviewsPage />} />
            <Route path="knowledge/audit" element={<AdminAuditLogPage />} />
            <Route path="ai-settings" element={<AISettingsPage />} />
          </Route>
        </Route>
        <Route path="/bounties" element={<AuthGuard><Navigate to="/projects" replace /></AuthGuard>} />
        <Route path="/time/*" element={<AuthGuard><Navigate to="/dashboard" replace /></AuthGuard>} />
        <Route path="/time" element={<AuthGuard><Navigate to="/dashboard" replace /></AuthGuard>} />
        <Route path="/*" element={
          <AuthGuard>
            <MainApp />
          </AuthGuard>
        } />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </>
  );
}

export default App;
