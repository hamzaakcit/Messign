import { useQuery } from '@tanstack/react-query';
import { getPopupAnalyticsSummary, type PopupAudienceKindStats, type PopupTriggerTypeStats, type WebsiteInstallation } from '../websiteApi';
import { conversionText } from './CampaignResults';
import { Button, Empty, ErrorLine } from '../ui';

/**
 * Phase 8J — installation-wide rollup across every pop-up campaign at this installation, grouped by
 * trigger type and by the audience rule's own top-level kind (not an invented segment taxonomy — see
 * `popupStats.ts`'s header comment on the server side). Each row's own impressions/leads/conversionRate
 * is the lifetime total across however many campaigns currently share that trigger type or audience kind;
 * `campaignCount` is shown alongside so a reader can tell "no campaigns of this kind" apart from
 * "campaigns exist, but no traffic yet".
 */

const TRIGGER_TYPE_LABEL: Record<string, string> = {
  page_load: 'Page load', manual: 'Manual', delay: 'Delay', scroll_percentage: 'Scroll percentage',
  exit_intent: 'Exit intent', page_count: 'Page count', returning_visitor: 'Returning visitor',
  specific_url: 'Specific URL', custom_event: 'Custom event', inactivity: 'Inactivity',
  product_viewed: 'Product viewed', cart_add: 'Added to cart', checkout_started: 'Checkout started',
  cart_abandonment: 'Cart abandonment',
};
const AUDIENCE_KIND_LABEL: Record<string, string> = {
  all: 'Everyone', new_visitors: 'New visitors', returning_visitors: 'Returning visitors',
  viewed_page: 'Viewed a page', performed_event: 'Performed an event', did_not_perform_event: 'Did not perform an event',
  current_page: 'Current page', referrer: 'Referrer', device: 'Device type', and: 'Combined rule (AND)', or: 'Combined rule (OR)',
};

function Table<T extends { campaignCount: number; impressions: number; uniqueImpressions: number; clicks: number; leads: number; conversionRate: number }>({
  rows, keyLabel, keyOf, labelOf, testId,
}: {
  rows: T[]; keyLabel: string; keyOf: (row: T) => string; labelOf: (key: string) => string; testId: string;
}): JSX.Element {
  if (rows.length === 0) return <Empty>No pop-up campaigns to break down yet.</Empty>;
  return (
    <div className="overflow-x-auto rounded-md border border-app-border" data-testid={testId}>
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-app-muted">
            <th className="px-2 py-1 font-medium">{keyLabel}</th>
            <th className="px-2 py-1 font-medium">Campaigns</th>
            <th className="px-2 py-1 font-medium">Impressions</th>
            <th className="px-2 py-1 font-medium">Unique</th>
            <th className="px-2 py-1 font-medium">Clicks</th>
            <th className="px-2 py-1 font-medium">Leads</th>
            <th className="px-2 py-1 font-medium">Conversion</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const key = keyOf(row);
            return (
              <tr key={key} className="border-t border-app-border text-app-text" data-testid={`${testId}-row-${key}`}>
                <td className="px-2 py-1">{labelOf(key)}</td>
                <td className="px-2 py-1">{row.campaignCount.toLocaleString()}</td>
                <td className="px-2 py-1">{row.impressions.toLocaleString()}</td>
                <td className="px-2 py-1">{row.uniqueImpressions.toLocaleString()}</td>
                <td className="px-2 py-1">{row.clicks.toLocaleString()}</td>
                <td className="px-2 py-1">{row.leads.toLocaleString()}</td>
                <td className="px-2 py-1">{conversionText(row)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function PopupAnalyticsSummary({ installation, onClose }: { installation: WebsiteInstallation; onClose: () => void }): JSX.Element {
  const summary = useQuery({
    queryKey: ['engage', 'website', 'popup-campaigns', installation.id, 'analytics-summary'],
    queryFn: () => getPopupAnalyticsSummary(installation.id),
  });

  return (
    <div className="space-y-4 rounded-lg border border-app-border bg-app-card p-4" data-testid="popup-analytics-summary">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-app-text">Program analytics — all campaigns at this installation</p>
        <Button onClick={onClose} testId="popup-analytics-summary-close">Close</Button>
      </div>

      {summary.isPending && (
        <div className="space-y-2" aria-busy="true" data-testid="popup-analytics-summary-loading">
          {Array.from({ length: 2 }, (_, i) => <div key={i} className="h-20 animate-pulse rounded-lg bg-app-muted/15" />)}
        </div>
      )}
      {summary.isError && <ErrorLine error={summary.error} />}
      {summary.data && (
        <>
          <div>
            <p className="mb-2 text-xs font-medium text-app-muted">By trigger type</p>
            <Table<PopupTriggerTypeStats>
              rows={summary.data.byTriggerType} keyLabel="Trigger" keyOf={(r) => r.triggerType}
              labelOf={(k) => TRIGGER_TYPE_LABEL[k] ?? k} testId="popup-analytics-by-trigger"
            />
          </div>
          <div>
            <p className="mb-2 text-xs font-medium text-app-muted">By audience</p>
            <Table<PopupAudienceKindStats>
              rows={summary.data.byAudienceKind} keyLabel="Audience" keyOf={(r) => r.audienceKind}
              labelOf={(k) => AUDIENCE_KIND_LABEL[k] ?? k} testId="popup-analytics-by-audience"
            />
          </div>
        </>
      )}
    </div>
  );
}
