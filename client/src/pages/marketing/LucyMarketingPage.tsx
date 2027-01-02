import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  EngagePanels, EngageQuickActions, EngageSectionBody, EngageTabStrip, useEngageAccess, useEngageWorkspace,
} from '@/engage/engageWorkspace';
import { useInFrame } from '@/engage/shell/frameContext';
import { ROUTES } from '@/lib/routes';
import { marketingAPI, type ContentItem } from '@/lib/marketingApi';
import { useAuthStore } from '@/stores/authStore';
import { ViewportWrapper } from '@/pages/marketing/components/bento/ViewportWrapper';
import { ContentTenantSwitch } from '@/pages/marketing/components/ContentTenantSwitch';
import { useContentTenant } from '@/pages/marketing/lib/contentTenant';
import {
  OFFER_FILTERS,
  parseOfferFilter,
  shopOfferRows,
  studioEmailRows,
  type ShopOfferRow,
} from '@/pages/marketing/lib/shopOffers';
import { usedCampaigns } from '@/pages/marketing/lib/offerCampaign';
import { cn } from '@/lib/utils';
import { useMarketingContext } from './MarketingContext';
import { useCanWriteMarketing } from './lib/marketingWrite';
import { MarketingReadOnlyNote } from './components/MarketingReadOnlyNote';

const MORE_LINKS: Array<{ label: string; path: string }> = [
  { label: 'Calendar', path: ROUTES.MARKETING_CALENDAR },
  { label: 'Builder', path: ROUTES.MARKETING_BUILDER },
  { label: 'Shop settings', path: ROUTES.MARKETING_SHOP },
];

/**
 * Shop counter at `/marketing`. Offers for the selected shop and one entry into Lucy Studio.
 *
 * Where the organization may use engage (ADR-016), the same page carries the engage sections as tabs after Offers,
 * their create actions under More, and their record panels. In the new frame (ADR-062) those are in the frame's own menu
 * and this page is only the offers.
 */
export function LucyMarketingPage(): JSX.Element {
  const ctx = useMarketingContext();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const userId = useAuthStore((s) => s.user?.authUserId ?? s.user?.id ?? null);
  const { setup } = useContentTenant();
  const [items, setItems] = useState<ContentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const access = useEngageAccess();
  const canWrite = useCanWriteMarketing();
  const inFrame = useInFrame();
  const engage = inFrame ? { available: false, isAdmin: false } : access;
  const workspace = useEngageWorkspace('lucy', engage.isAdmin);
  const onOffers = !engage.available || workspace.tab === 'lucy';

  const load = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoadError(null);
    try {
      const [offers, posts, emails] = await Promise.all([
        marketingAPI.listContent(userId, { contentType: 'offer', pageSize: '50' }),
        marketingAPI.listContent(userId, { channel: 'instagram', pageSize: '200' }),
        marketingAPI.listContent(userId, { channel: 'email', pageSize: '200' }),
      ]);
      const byId = new Map<string, ContentItem>();
      for (const item of [...offers.data, ...posts.data, ...emails.data]) byId.set(item.id, item);
      setItems([...byId.values()]);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load offers');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load, setup.orgKey]);

  // Anything done in the offer panel (a new still, Looks good, Approve) changes the card: reload when it closes.
  const panelOpen = ctx.detail?.type === 'content';
  const wasPanelOpen = useRef(false);
  useEffect(() => {
    if (wasPanelOpen.current && !panelOpen) void load();
    wasPanelOpen.current = panelOpen;
  }, [panelOpen, load]);

  useEffect(() => {
    const st = location.state as { openInstagramAi?: boolean } | null;
    if (!st?.openInstagramAi) return;
    navigate(ROUTES.MARKETING_OFFER_NEW, { replace: true });
  }, [location.state, location.pathname, location.search, navigate]);

  const rows = shopOfferRows(items, setup);
  const emailDrafts = studioEmailRows(items);
  const filter = parseOfferFilter(searchParams.get('status'));
  const campaigns = usedCampaigns(rows.map((row) => row.offer));
  const campaignParam = searchParams.get('campaign') ?? '';
  const campaignFilter = campaigns.some((c) => c.id === campaignParam) ? campaignParam : '';
  const visibleRows = rows.filter(
    (row) => (filter === 'all' || row.stage === filter) && (!campaignFilter || row.campaignId === campaignFilter),
  );
  const setCampaignFilter = (next: string) => {
    setSearchParams((prev) => {
      const params = new URLSearchParams(prev);
      if (next) params.set('campaign', next);
      else params.delete('campaign');
      return params;
    }, { replace: true });
  };
  const setFilter = (next: string) => {
    setSearchParams((prev) => {
      const params = new URLSearchParams(prev);
      if (next === 'all') params.delete('status');
      else params.set('status', next);
      return params;
    }, { replace: true });
  };

  // Old Pipeline and approval links arrive as `?contentId=…`.
  const linkedId = searchParams.get('contentId');
  const { openDetail, closeDetail } = ctx;
  useEffect(() => {
    if (!linkedId) return;
    openDetail({ type: 'content', id: linkedId });
    setSearchParams((prev) => {
      const params = new URLSearchParams(prev);
      params.delete('contentId');
      return params;
    }, { replace: true });
  }, [linkedId, openDetail, setSearchParams]);

  // A newly saved or older draft may be outside the current list page. The editor fetches
  // it directly and surfaces any access error. Close the editor when the user changes shop.
  const previousShop = useRef(setup.orgKey);
  useEffect(() => {
    if (previousShop.current !== setup.orgKey) closeDetail();
    previousShop.current = setup.orgKey;
  }, [setup.orgKey, closeDetail]);

  return (
    <ViewportWrapper className="relative min-h-0 flex-1 bg-[#f4efe8]">
      <div className="flex h-full min-h-0 flex-col text-[#1c1917]">
        <header className="flex flex-wrap items-end gap-3 border-b border-[#e7e0d6] px-4 py-3">
          <div data-theme="light" className="w-48 text-app-text">
            <ContentTenantSwitch />
          </div>
          <button
            type="button"
            className="mb-1 text-sm text-[#78716c]"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((open) => !open)}
          >
            More
          </button>
          <button type="button" className="mb-1 text-sm" onClick={() => navigate(ROUTES.MARKETING_REELS)}>
            Saved Reels
          </button>
          {canWrite ? (
            <button
              type="button"
              className="ml-auto min-h-10 rounded-xl bg-[#573868] px-4 text-sm font-medium text-white hover:bg-[#69487b]"
              onClick={() => navigate(ROUTES.MARKETING_OFFER_NEW)}
            >
              Ask Lucy
            </button>
          ) : null}
        </header>
        {moreOpen ? (
          <div className="border-b border-[#e7e0d6] px-4 py-2">
            <nav aria-label="More" className="flex flex-wrap gap-3">
              {MORE_LINKS.map((link) => (
                <button
                  key={link.path}
                  type="button"
                  className="text-sm"
                  onClick={() => navigate(link.path)}
                >
                  {link.label}
                </button>
              ))}
            </nav>
            {engage.available ? (
              <div data-theme="light" className="mt-2 grid max-w-md grid-cols-2 gap-1.5 text-app-text" data-testid="engage-create">
                <EngageQuickActions workspace={workspace} />
              </div>
            ) : null}
          </div>
        ) : null}
        {engage.available ? (
          <div data-theme="light" className="border-b border-[#e7e0d6] px-4 py-2 text-app-text">
            <EngageTabStrip workspace={workspace} withLucy lucyLabel="Offers" />
          </div>
        ) : null}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6">
          {onOffers ? (
            <div className="mx-auto w-full max-w-xl">
              <h1 className="text-lg font-medium">{setup.brandName}</h1>
              {canWrite ? null : <MarketingReadOnlyNote className="mt-3" />}
              {loading ? <p className="mt-4 text-sm text-[#78716c]">Loading offers</p> : null}
              {loadError ? (
                <div className="mt-4 rounded-2xl border border-[#e7e0d6] bg-white p-5">
                  <p className="text-sm text-red-700">{loadError}</p>
                  <button type="button" className="mt-3 text-sm" onClick={() => void load()}>
                    Try again
                  </button>
                </div>
              ) : null}
              {!loading && !loadError && rows.length === 0 && emailDrafts.length === 0 ? (
                <div className="mt-4 rounded-2xl border border-[#e7e0d6] bg-white p-5">
                  <p className="text-sm text-[#78716c]">No offers for {setup.brandName}.</p>
                </div>
              ) : null}
              {rows.length > 0 ? (
                <div role="group" aria-label="Offer status" className="mt-3 flex flex-wrap gap-1.5">
                  {OFFER_FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={filter === f.id}
                      onClick={() => setFilter(f.id)}
                      className={cn(
                        'rounded-full border px-3 py-1 text-xs',
                        filter === f.id ? 'border-[#1c1917] bg-[#1c1917] text-white' : 'border-[#e7e0d6] bg-white text-[#44403c] hover:border-[#a8a29e]',
                      )}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              ) : null}
              {campaigns.length > 0 ? (
                <label className="mt-3 flex items-center gap-2 text-xs text-[#78716c]">
                  Campaign
                  <select
                    value={campaignFilter}
                    onChange={(e) => setCampaignFilter(e.target.value)}
                    className="rounded-lg border border-[#e7e0d6] bg-white px-2 py-1 text-xs text-[#1c1917]"
                  >
                    <option value="">All campaigns</option>
                    {campaigns.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </label>
              ) : null}
              {rows.length > 0 && visibleRows.length === 0 ? (
                <p className="mt-4 text-sm text-[#78716c]">No offers in this view.</p>
              ) : null}
              <ul className="mt-4 space-y-4">
                {visibleRows.map((row) => (
                  <li key={row.offer.id}>
                    <OfferLine
                      row={row}
                      onOpen={() => ctx.openDetail({ type: 'content', id: row.offer.id })}
                      onOpenEmail={
                        row.emailChild
                          ? () => ctx.openDetail({ type: 'content', id: row.emailChild!.id })
                          : undefined
                      }
                    />
                  </li>
                ))}
              </ul>
              {emailDrafts.length > 0 ? (
                <div className="mt-8" data-testid="lucy-studio-emails">
                  <h2 className="text-sm font-medium text-[#1c1917]">Emails</h2>
                  <p className="mt-1 text-xs text-[#78716c]">Saved Email Studio drafts stay here.</p>
                  <ul className="mt-3 space-y-4">
                    {emailDrafts.map((email) => (
                      <li key={email.id}>
                        <EmailCard
                          email={email}
                          onOpen={() => ctx.openDetail({ type: 'content', id: email.id })}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : (
            <div data-theme="light" className="mx-auto w-full max-w-5xl rounded-2xl border border-[#e7e0d6] bg-white p-4 text-app-text">
              <EngageSectionBody workspace={workspace} />
            </div>
          )}
        </div>
      </div>
      {engage.available ? (
        <div data-theme="light" className="text-app-text">
          <EngagePanels workspace={workspace} />
        </div>
      ) : null}
    </ViewportWrapper>
  );
}

function OfferLine({
  row,
  onOpen,
  onOpenEmail,
}: {
  row: ShopOfferRow;
  onOpen: () => void;
  onOpenEmail?: () => void;
}): JSX.Element {
  const still = row.child?.image_url || row.offer.image_url;
  const emailHtml = row.emailChild?.body_html?.trim() ?? '';
  const emailPending = Boolean(row.emailChild) && !emailHtml;
  return (
    <div className="overflow-hidden rounded-2xl border border-[#e7e0d6] bg-white">
      <button type="button" onClick={onOpen} className="w-full text-left">
        {still ? (
          <img src={still} alt="" className="h-64 w-full object-cover" />
        ) : emailHtml ? (
          <span className="block h-64 overflow-hidden bg-white" aria-hidden>
            <iframe title="" sandbox="" srcDoc={emailHtml} className="pointer-events-none h-[520px] w-full origin-top scale-[0.5]" tabIndex={-1} />
          </span>
        ) : (
          <span className="flex h-64 items-center justify-center bg-[#f4efe8] text-sm text-[#78716c]">
            {emailPending ? 'Email designing…' : 'No still yet'}
          </span>
        )}
        <span className="flex items-baseline justify-between gap-3 px-4 py-3">
          <span className="min-w-0">
            <span className="block truncate text-base">{row.product}</span>
            {row.price ? <span className="block text-sm text-[#78716c]">{row.price}</span> : null}
            {row.campaignName ? <span className="block text-xs text-[#78716c]">{row.campaignName}</span> : null}
          </span>
          <span className="text-xs text-[#78716c]">{row.step}</span>
        </span>
      </button>
      {row.emailChild && still ? (
        <button
          type="button"
          onClick={onOpenEmail}
          className="flex w-full items-center justify-between gap-3 border-t border-[#e7e0d6] px-4 py-2.5 text-left hover:bg-[#faf8f5]"
          data-testid="offer-email-chip"
        >
          <span className="min-w-0 truncate text-xs text-[#44403c]">
            {emailHtml ? (row.emailChild.title || 'Email ready') : 'Email designing…'}
          </span>
          <span className="shrink-0 text-[10px] uppercase tracking-wide text-[#78716c]">Open email</span>
        </button>
      ) : null}
    </div>
  );
}

function EmailCard({ email, onOpen }: { email: ContentItem; onOpen: () => void }): JSX.Element {
  const html = email.body_html?.trim() ?? '';
  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full overflow-hidden rounded-2xl border border-[#e7e0d6] bg-white text-left"
      data-testid="lucy-email-card"
    >
      {html ? (
        <span className="block h-64 overflow-hidden bg-white" aria-hidden>
          <iframe title="" sandbox="" srcDoc={html} className="pointer-events-none h-[520px] w-full origin-top scale-[0.5]" tabIndex={-1} />
        </span>
      ) : (
        <span className="flex h-40 items-center justify-center bg-[#f4efe8] text-sm text-[#78716c]">
          Designing in Email Studio…
        </span>
      )}
      <span className="flex items-baseline justify-between gap-3 px-4 py-3">
        <span className="min-w-0 truncate text-base">{email.title || 'Email'}</span>
        <span className="text-xs text-[#78716c]">{html ? 'Ready' : 'Writing'}</span>
      </span>
    </button>
  );
}
