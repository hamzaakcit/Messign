import { useEffect, useState, type ReactNode } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getWebsiteVisitor, listWebsiteInstallations, listWebsiteVisitors, revokeWebsiteVisitor,
  type VisitorDetail, type VisitorSort, type VisitorStatus, type WebsiteEnvironment, type WebsiteInstallation,
} from './websiteApi';
import { ConsentPolicies } from './ConsentPolicyView';
import { WebsiteAnalytics } from './WebsiteAnalytics';
import { WebsitePush } from './WebsitePush';
import { WebsitePopups } from './popupEditor/WebsitePopups';
import { AddWebsite, WebsiteSetup } from './WebsiteSetup';
import { setEngageLeaveGuard, type EngageLeaveTab } from './leaveGuard';
import { Button, Empty, ErrorLine, Select, formatTime } from './ui';

/** Website visitors for a tenant admin: installations, a filtered list, and one visitor in the page panel. */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE = 50;

const STATUS_LABEL: Record<VisitorStatus, string> = { active: 'Active', expired: 'Expired', revoked: 'Revoked' };
const INSTALL_STATUS: Record<WebsiteInstallation['status'], string> = { pending: 'Pending', active: 'Active', disabled: 'Disabled' };
const VERIFY_STATUS: Record<WebsiteInstallation['verificationStatus'], string> = { unverified: 'Unverified', verified: 'Verified', expired: 'Expired' };
const MODE_LABEL: Record<WebsiteInstallation['mode'], string> = { test: 'Test mode', live: 'Live' };
const ENVIRONMENTS: WebsiteEnvironment[] = ['development', 'staging', 'production'];

const STATUS_STYLE: Record<VisitorStatus, string> = {
  active: 'bg-emerald-500/15 text-emerald-700',
  expired: 'bg-app-muted/20 text-app-muted',
  revoked: 'bg-red-500/15 text-red-600',
};

function statusOf(error: unknown): number | undefined {
  return (error as { status?: number } | null)?.status;
}

function VisitorBadge({ status }: { status: VisitorStatus }): JSX.Element {
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
}

function SkeletonRows({ testId, label }: { testId: string; label: string }): JSX.Element {
  return (
    <div data-testid={testId} aria-busy="true" aria-label={label} className="mt-4 space-y-2">
      {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-10 animate-pulse rounded-md bg-app-muted/20" />)}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }): JSX.Element {
  return (
    <div className="grid grid-cols-1 gap-0.5 border-t border-app-border py-2 sm:grid-cols-[11rem_1fr] sm:gap-3">
      <dt className="text-xs font-medium uppercase tracking-wide text-app-muted">{label}</dt>
      <dd className="break-all text-sm text-app-text">{children}</dd>
    </div>
  );
}

function installationName(label: string | null, origin: string): string {
  return label?.trim() ? label : origin;
}

/** Asks once, then confirms. Disabling an installation is temporary; revoking this visitor is not. */
function RevokeControl({ visitor }: { visitor: VisitorDetail }): JSX.Element {
  const qc = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);
  const [already, setAlready] = useState(false);
  const revoke = useMutation({
    mutationFn: () => revokeWebsiteVisitor(visitor.id),
    onSuccess: async (result) => {
      setConfirming(false);
      setDone(true);
      setAlready(result.alreadyRevoked);
      await qc.invalidateQueries({ queryKey: ['engage', 'website'] });
    },
  });
  if (visitor.revokedAt || done) {
    return (
      <div className="space-y-2">
        {already && <p className="text-sm text-app-muted">This visitor was already revoked. The original time is unchanged.</p>}
        <p className="text-sm text-app-muted">This visitor token cannot be restored.</p>
      </div>
    );
  }
  if (!confirming) {
    return <Button kind="danger" onClick={() => { setAlready(false); setConfirming(true); }} testId="revoke-visitor">Revoke visitor</Button>;
  }
  return (
    <div role="group" aria-labelledby="revoke-visitor-title" className="space-y-3 rounded-md border border-amber-500/40 bg-amber-500/5 p-3">
      <p id="revoke-visitor-title" className="text-sm font-medium text-app-text">Revoke this visitor?</p>
      <p id="revoke-visitor-effect" className="text-sm text-amber-800">This permanently invalidates the existing visitor token. The token cannot be restored.</p>
      <p id="revoke-visitor-disable" className="text-sm text-app-text">Disabling the installation blocks visitor operations only while that installation stays disabled. Turning it back on lets an unrevoked token work again. Revoking this visitor does not.</p>
      <ErrorLine error={revoke.error} />
      <div className="flex flex-wrap gap-2">
        <Button kind="danger" autoFocus describedBy="revoke-visitor-effect revoke-visitor-disable" onClick={() => revoke.mutate()} disabled={revoke.isPending} testId="confirm-revoke-visitor">
          {revoke.isPending ? 'Revoking…' : 'Yes, revoke this visitor'}
        </Button>
        <Button onClick={() => setConfirming(false)} disabled={revoke.isPending}>Cancel</Button>
      </div>
    </div>
  );
}

/** One visitor, opened in the page slide-over. */
export function VisitorDetail({ id }: { id: string }): JSX.Element {
  const q = useQuery({ queryKey: ['engage', 'website', 'visitor', id], queryFn: () => getWebsiteVisitor(id) });
  if (q.isPending) return <SkeletonRows testId="visitor-detail-loading" label="Loading visitor" />;
  if (statusOf(q.error) === 403) return <p role="alert" className="text-sm text-app-muted">Only a tenant admin can view this visitor.</p>;
  if (q.error || !q.data) {
    return (
      <div className="space-y-2">
        <ErrorLine error={q.error ?? new Error('Not found')} />
        <Button onClick={() => void q.refetch()} testId="retry-visitor">Try again</Button>
      </div>
    );
  }
  const v = q.data;
  return (
    <div data-testid="visitor-detail" className="space-y-4">
      <dl>
        <Fact label="Visitor ID"><span className="font-mono text-xs">{v.id}</span></Fact>
        <Fact label="Installation">{installationName(v.label, v.origin)}</Fact>
        <Fact label="Origin">{v.origin}</Fact>
        <Fact label="Environment">{v.environment}</Fact>
        <Fact label="Status"><VisitorBadge status={v.status} /></Fact>
        <Fact label="Created">{formatTime(v.createdAt)}</Fact>
        <Fact label="First seen">{formatTime(v.firstSeenAt)}</Fact>
        <Fact label="Last seen">{formatTime(v.lastSeenAt)}</Fact>
        <Fact label="Expiration">{formatTime(v.expiresAt)}</Fact>
        <Fact label="Revoked">{formatTime(v.revokedAt)}</Fact>
        <Fact label="Revoked by">{v.revokedBy ?? '—'}</Fact>
        <Fact label="Recovery">{v.recoveryState === 'open' ? 'Open' : 'Closed'}</Fact>
        <Fact label="Recovery expiration">{formatTime(v.recoveryExpiresAt)}</Fact>
        <Fact label="Scheduled deletion">{formatTime(v.deletesAt)}</Fact>
      </dl>
      <RevokeControl visitor={v} />
    </div>
  );
}

export type WebsiteArea = 'visitors' | 'consent' | 'analytics' | 'push' | 'popups' | 'setup';
const AREAS: ReadonlyArray<{ id: WebsiteArea; label: string }> = [
  { id: 'visitors', label: 'Visitors' }, { id: 'consent', label: 'Consent policies' }, { id: 'analytics', label: 'Analytics' },
  { id: 'push', label: 'Push' }, { id: 'popups', label: 'Pop-ups' }, { id: 'setup', label: 'Setup' },
];
type PendingMove =
  | { kind: 'section'; area: WebsiteArea; installationId: string }
  | { kind: 'hub'; tab: EngageLeaveTab };

/** One pop-up or notification that the list of everything opens here (LW-11). Without `id`: a new notification. */
export interface SiteStart { area: 'popups' | 'push'; installationId?: string; id?: string; results?: boolean; again?: boolean; ready?: 'welcome' | 'cart' }

/**
 * The Website section: installation cards, filters, and the visitor table. The new frame (ADR-062) shows its parts on
 * different pages: `areas` are the parts for one of them, `place` is that page's name for the unsaved-work check, and
 * `onSetUp` leads to the page with the setup.
 */
export function WebsiteSection({ onOpen, onHubLeave, areas, place = 'website', onSetUp, start }: {
  onOpen: (id: string) => void; onHubLeave?: (tab: EngageLeaveTab) => void;
  areas?: readonly WebsiteArea[]; place?: EngageLeaveTab; onSetUp?: () => void; start?: SiteStart;
}): JSX.Element {
  const [installationId, setInstallationId] = useState(start?.installationId ?? '');
  const [area, setArea] = useState<WebsiteArea>(start?.area ?? areas?.[0] ?? 'visitors');
  const [consentDirty, setConsentDirty] = useState(false);
  const [popupsDirty, setPopupsDirty] = useState(false);
  const [pushDirty, setPushDirty] = useState(false);
  const [adding, setAdding] = useState(false);
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);
  const [environment, setEnvironment] = useState<'' | WebsiteEnvironment>('');
  const [status, setStatus] = useState<'' | VisitorStatus>('');
  const [sort, setSort] = useState<VisitorSort>('created_at');
  const [input, setInput] = useState('');
  const [q, setQ] = useState('');

  useEffect(() => {
    const t = window.setTimeout(() => setQ(input.trim()), 300);
    return () => window.clearTimeout(t);
  }, [input]);

  const searchInvalid = q.length > 0 && !UUID_RE.test(q);
  const visitorId = searchInvalid ? null : q || null;
  const filtered = Boolean(installationId || environment || status || visitorId);

  const installations = useQuery({ queryKey: ['engage', 'website', 'installations'], queryFn: listWebsiteInstallations });
  const visitors = useInfiniteQuery({
    queryKey: ['engage', 'website', 'visitors', { installationId, environment, status, sort, q: visitorId }],
    queryFn: ({ pageParam }) => listWebsiteVisitors({
      limit: PAGE,
      cursor: pageParam,
      sort,
      installationId: installationId || null,
      environment: environment || null,
      status: status || null,
      q: visitorId,
    }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });

  const sites = installations.data?.installations ?? [];
  // On a page of its own a part opens with the first website; only the visitor list can show all of them together.
  const selectedSite = sites.find((site) => site.id === installationId) ?? (areas && area !== 'visitors' ? sites[0] : undefined) ?? null;

  // Both the consent editor and the pop-up campaign editor track their own dirty state and report it here
  // (ConsentPolicies' `onDirtyChange`, PopupEditorShell's via WebsitePopups) — whichever one is the active
  // area is the one that can block a move away from it.
  const areaDirty = (area === 'consent' && consentDirty) || (area === 'popups' && popupsDirty) || (area === 'push' && pushDirty);

  function requestMove(next: { area: WebsiteArea; installationId: string }): void {
    if (pendingMove) return;
    const leaving = areaDirty && (next.area !== area || next.installationId !== (selectedSite?.id ?? ''));
    if (leaving) {
      setPendingMove({ kind: 'section', ...next });
      return;
    }
    setArea(next.area);
    setInstallationId(next.installationId);
  }

  function confirmMove(): void {
    if (!pendingMove) return;
    if (pendingMove.kind === 'hub') {
      const next = pendingMove.tab;
      setPendingMove(null);
      setConsentDirty(false);
      setPopupsDirty(false);
      setPushDirty(false);
      setEngageLeaveGuard(null);
      onHubLeave?.(next);
      return;
    }
    setArea(pendingMove.area);
    setInstallationId(pendingMove.installationId);
    setPendingMove(null);
  }

  /** What was opened from the list leads back to it. It asked about unsaved work itself, so nothing else has to. */
  const isStart = (a: WebsiteArea): boolean => start !== undefined && a === start.area && (!start.installationId || start.installationId === selectedSite?.id);
  const backToList = (): void => { setEngageLeaveGuard(null); onHubLeave?.('campaigns'); };

  useEffect(() => {
    if (!areaDirty) {
      setEngageLeaveGuard(null);
      return undefined;
    }
    setEngageLeaveGuard((next) => {
      if (next === place) return true;
      setPendingMove((current) => current ?? { kind: 'hub', tab: next });
      return false;
    });
    return () => setEngageLeaveGuard(null);
  }, [areaDirty, place]);

  if (statusOf(installations.error) === 403 || statusOf(visitors.error) === 403) {
    return <p role="alert" data-testid="website-unauthorized" className="text-sm text-app-muted">Only a tenant admin can view website visitors and consent policies.</p>;
  }

  const rows = visitors.data?.pages.flatMap((p) => p.visitors) ?? [];
  const serverEnvironment = installations.data?.environment ?? null;
  const shownAreas = areas ? AREAS.filter((a) => areas.includes(a.id)).sort((a, b) => areas.indexOf(a.id) - areas.indexOf(b.id)) : AREAS;
  const canSetUp = !areas || areas.includes('setup');

  return (
    <div data-testid="hub-website">
      {!areas && <p className="text-sm text-app-muted">Choose a website to see its visitors, consent policy, pop-ups and setup. Creating new visitors is off unless it has been turned on for this workspace.</p>}
      {!(areas && installations.data && sites.length === 0) && (
        <div role="tablist" aria-label="Website" className="mt-4 flex flex-wrap gap-1.5">
          {shownAreas.map((a) => (
            <button
              key={a.id}
              type="button"
              role="tab"
              aria-selected={area === a.id}
              data-testid={`website-area-${a.id}`}
              onClick={() => requestMove({ area: a.id, installationId: selectedSite?.id ?? '' })}
              className={`rounded-md border px-3 py-1.5 text-sm ${area === a.id ? 'border-violet-400/60 bg-violet-500/10 text-app-text' : 'border-app-border text-app-muted'}`}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}

      {installations.isPending && <SkeletonRows testId="installations-loading" label="Loading installations" />}
      {installations.error && statusOf(installations.error) !== 403 && (
        <div className="mt-4 space-y-2">
          <ErrorLine error={installations.error} />
          <Button onClick={() => void installations.refetch()} testId="retry-installations">Try again</Button>
        </div>
      )}
      {sites.length > (areas && !canSetUp ? 1 : 0) && (
        <div className="mt-4 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Installations">
          {(!areas || area === 'visitors') && (
            <button
              type="button"
              aria-pressed={!selectedSite}
              onClick={() => requestMove({ area, installationId: '' })}
              className={`shrink-0 rounded-md border px-3 py-2 text-left text-sm ${!selectedSite ? 'border-violet-400/60 bg-violet-500/10' : 'border-app-border'}`}
            >
              <span className="font-medium text-app-text">All installations</span>
            </button>
          )}
          {sites.map((site) => (
            <button
              key={site.id}
              type="button"
              aria-pressed={selectedSite?.id === site.id}
              onClick={() => requestMove({ area, installationId: site.id })}
              data-testid={`installation-${site.id}`}
              className={`shrink-0 rounded-md border px-3 py-2 text-left text-sm ${selectedSite?.id === site.id ? 'border-violet-400/60 bg-violet-500/10' : 'border-app-border'}`}
            >
              <span className="block font-medium text-app-text">{installationName(site.label, site.origin)}</span>
              <span className="block text-xs text-app-muted">{site.origin}</span>
              <span className="mt-1 block text-xs text-app-muted">{site.environment} · {INSTALL_STATUS[site.status]} · {VERIFY_STATUS[site.verificationStatus]}{site.status === 'active' ? ` · ${MODE_LABEL[site.mode]}` : ''}</span>
            </button>
          ))}
          {!adding && canSetUp && (
            <button type="button" onClick={() => setAdding(true)} data-testid="website-add" className="shrink-0 rounded-md border border-dashed border-app-border px-3 py-2 text-sm text-app-text hover:bg-app-muted/10">
              Add website
            </button>
          )}
        </div>
      )}
      {installations.data && sites.length === 0 && !canSetUp && (
        <div data-testid="website-none" className="mt-4 space-y-3">
          <p className="text-sm text-app-text">Your website is not connected yet. It takes a few minutes, and you need one line of code on your pages.</p>
          <Button kind="primary" onClick={onSetUp} testId="website-none-set-up">Connect your website</Button>
        </div>
      )}
      {installations.data && canSetUp && (adding || sites.length === 0) && (
        <AddWebsite
          environment={serverEnvironment}
          first={sites.length === 0}
          onCancel={sites.length > 0 ? () => setAdding(false) : undefined}
          onAdded={(site) => { setAdding(false); requestMove({ area: 'setup', installationId: site.id }); }}
        />
      )}
      {pendingMove && (
        <div role="group" aria-labelledby="consent-discard-title" data-testid="consent-discard-guard" className="mt-4 space-y-3 rounded-md border border-amber-500/40 bg-amber-500/5 p-3">
          <p id="consent-discard-title" className="text-sm font-medium text-app-text">Discard unsaved changes?</p>
          <p className="text-sm text-app-text">
            {area === 'popups' ? 'This pop-up campaign has' : area === 'push' ? 'This notification has' : 'This draft has'} edits that are not saved. Leaving this {area === 'popups' ? 'campaign' : area === 'push' ? 'notification' : 'installation'} discards them.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button kind="danger" onClick={confirmMove} testId="consent-discard">Discard changes</Button>
            <Button onClick={() => setPendingMove(null)} testId="consent-keep">Keep editing</Button>
          </div>
        </div>
      )}
      {area === 'consent' && sites.length > 0 && !selectedSite && (
        <p className="mt-4 text-sm text-app-muted" data-testid="consent-choose-installation">Select an installation to manage its consent policy.</p>
      )}
      {area === 'consent' && selectedSite && (
        <ConsentPolicies key={selectedSite.id} installation={selectedSite} onDirtyChange={setConsentDirty} />
      )}

      {area === 'analytics' && sites.length > 0 && !selectedSite && (
        <p className="mt-4 text-sm text-app-muted" data-testid="analytics-choose-installation">Select an installation to see its analytics.</p>
      )}
      {area === 'analytics' && selectedSite && (
        <div className="mt-4"><WebsiteAnalytics key={selectedSite.id} installation={selectedSite} /></div>
      )}

      {area === 'push' && sites.length > 0 && !selectedSite && (
        <p className="mt-4 text-sm text-app-muted" data-testid="push-choose-installation">Select an installation to manage its push campaigns.</p>
      )}
      {area === 'push' && selectedSite && (
        <div className="mt-4"><WebsitePush key={selectedSite.id} installation={selectedSite} onDirtyChange={setPushDirty} {...(isStart('push') && { start, onDone: backToList })} /></div>
      )}

      {area === 'popups' && sites.length > 0 && !selectedSite && (
        <p className="mt-4 text-sm text-app-muted" data-testid="popups-choose-installation">Select an installation to manage its pop-up campaigns.</p>
      )}
      {area === 'popups' && selectedSite && (
        <div className="mt-4">
          {selectedSite.status === 'active' && selectedSite.mode === 'test' && (
            <p className="mb-3 text-sm text-amber-800" data-testid="popups-test-mode">This website is in test mode: active pop-ups show only in your test browsers. Go live in Setup when you are ready.</p>
          )}
          <WebsitePopups
            key={selectedSite.id} installation={selectedSite} onDirtyChange={setPopupsDirty}
            {...(isStart('popups') && start?.id && { start: { id: start.id, results: start.results }, onDone: backToList })}
          />
        </div>
      )}

      {area === 'setup' && sites.length > 0 && !selectedSite && (
        <p className="mt-4 text-sm text-app-muted" data-testid="setup-choose-installation">Select a website to finish setting it up.</p>
      )}
      {area === 'setup' && selectedSite && <WebsiteSetup key={selectedSite.id} id={selectedSite.id} />}

      {area === 'visitors' && !(installations.data && sites.length === 0) && <>
      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <Select
          value={installationId}
          onChange={setInstallationId}
          ariaLabel="Installation"
          testId="visitor-installation"
          options={[{ value: '', label: 'All installations' }, ...sites.map((site) => ({ value: site.id, label: installationName(site.label, site.origin) }))]}
        />
        <Select
          value={environment}
          onChange={setEnvironment}
          ariaLabel="Environment"
          testId="visitor-environment"
          options={[{ value: '', label: 'All environments' }, ...ENVIRONMENTS.map((value) => ({ value, label: value }))]}
        />
        <Select
          value={status}
          onChange={setStatus}
          ariaLabel="Status"
          testId="visitor-status"
          options={[
            { value: '', label: 'All statuses' },
            { value: 'active', label: 'Active' },
            { value: 'expired', label: 'Expired' },
            { value: 'revoked', label: 'Revoked' },
          ]}
        />
        <Select
          value={sort}
          onChange={setSort}
          ariaLabel="Sort"
          testId="visitor-sort"
          options={[
            { value: 'created_at', label: 'Newest created' },
            { value: 'last_seen', label: 'Latest seen' },
            { value: 'expires_at', label: 'Latest expiration' },
          ]}
        />
        <input
          type="search"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Visitor ID"
          aria-label="Search by visitor ID"
          data-testid="visitor-search"
          className="input-theme font-mono text-sm"
        />
      </div>
      {searchInvalid && <p role="alert" className="mt-2 text-sm text-red-600">Search uses the visitor ID, which is a UUID.</p>}

      {visitors.isPending && <SkeletonRows testId="visitors-loading" label="Loading visitors" />}
      {visitors.isError && statusOf(visitors.error) !== 403 && (
        <div className="mt-4 space-y-2">
          <ErrorLine error={visitors.error} />
          <Button onClick={() => void visitors.refetch()} testId="retry-visitors">Try again</Button>
        </div>
      )}
      {!visitors.isPending && !visitors.isError && rows.length === 0 && (
        <Empty>{filtered ? 'No visitors match these filters.' : 'No visitors yet. They appear here after a website creates one.'}</Empty>
      )}

      {rows.length > 0 && (
        <div className="mt-4 overflow-x-auto rounded-md border border-app-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-app-muted/10 text-xs uppercase text-app-muted">
              <tr>
                <th className="px-3 py-2 font-medium">Visitor ID</th>
                <th className="px-3 py-2 font-medium">Installation</th>
                <th className="hidden px-3 py-2 font-medium sm:table-cell">Environment</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <SortHeader label="Created" sort="created_at" current={sort} onSort={setSort} />
                <th className="hidden px-3 py-2 font-medium md:table-cell">First seen</th>
                <SortHeader label="Last seen" sort="last_seen" current={sort} onSort={setSort} className="hidden lg:table-cell" />
                <SortHeader label="Expiration" sort="expires_at" current={sort} onSort={setSort} className="hidden xl:table-cell" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id}
                  data-testid={`visitor-row-${row.id}`}
                  onClick={() => onOpen(row.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter') onOpen(row.id); }}
                  tabIndex={0}
                  aria-label={`View visitor ${row.id}`}
                  className="cursor-pointer border-t border-app-border hover:bg-app-muted/10 focus:bg-app-muted/10 focus:outline-none"
                >
                  <td className="px-3 py-2 font-mono text-xs text-app-text">{row.id}</td>
                  <td className="px-3 py-2 text-app-text">{installationName(row.label, row.origin)}</td>
                  <td className="hidden px-3 py-2 text-app-muted sm:table-cell">{row.environment}</td>
                  <td className="px-3 py-2"><VisitorBadge status={row.status} /></td>
                  <td className="px-3 py-2 text-app-muted">{formatTime(row.createdAt)}</td>
                  <td className="hidden px-3 py-2 text-app-muted md:table-cell">{formatTime(row.firstSeenAt)}</td>
                  <td className="hidden px-3 py-2 text-app-muted lg:table-cell">{formatTime(row.lastSeenAt)}</td>
                  <td className="hidden px-3 py-2 text-app-muted xl:table-cell">{formatTime(row.expiresAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {visitors.hasNextPage && (
        <button
          type="button"
          onClick={() => void visitors.fetchNextPage()}
          disabled={visitors.isFetchingNextPage}
          data-testid="visitors-more"
          className="mt-4 rounded-md border border-app-border px-3 py-1.5 text-sm text-app-text hover:bg-app-muted/10 disabled:opacity-50"
        >
          {visitors.isFetchingNextPage ? 'Loading…' : 'Load more'}
        </button>
      )}
      </>}
    </div>
  );
}

function SortHeader({ label, sort, current, onSort, className = '' }: {
  label: string; sort: VisitorSort; current: VisitorSort; onSort: (sort: VisitorSort) => void; className?: string;
}): JSX.Element {
  const selected = current === sort;
  return (
    <th aria-sort={selected ? 'descending' : 'none'} className={`px-3 py-2 font-medium ${className}`}>
      <button type="button" onClick={() => onSort(sort)} className={selected ? 'text-app-text' : ''} aria-label={`Sort by ${label}, newest first`}>
        {label}
      </button>
    </th>
  );
}
