import { useQuery } from '@tanstack/react-query';
import { getPopupCampaignStats, listPopupLeads, type PopupCampaign, type WebsiteInstallation } from '../websiteApi';
import { Button, Empty, ErrorLine, formatTime } from '../ui';

/**
 * Phase 8I — basic campaign results: impressions/clicks/leads/conversion-rate plus a simple list of
 * captured leads. Deliberately minimal for the MVP (a count and a list, not a full CRM view) — a
 * marketing-manager reviewing a campaign's results needs to see what it captured, not browse a leads
 * database. Lifetime totals, no date-range picker.
 */

function StatTile({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div className="rounded-lg border border-app-border bg-app-card p-3">
      <p className="text-xs text-app-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold text-app-text">{value}</p>
    </div>
  );
}

function fieldSummary(fields: Record<string, string | boolean>): string {
  const parts = Object.entries(fields)
    .filter(([key]) => !key.startsWith('consent_'))
    .map(([key, value]) => `${key}: ${typeof value === 'boolean' ? (value ? 'yes' : 'no') : value}`);
  return parts.length > 0 ? parts.join(' · ') : '(no fields collected)';
}

export function CampaignResults({ installation, campaign, onClose }: {
  installation: WebsiteInstallation; campaign: PopupCampaign; onClose: () => void;
}): JSX.Element {
  const stats = useQuery({
    queryKey: ['engage', 'website', 'popup-campaigns', installation.id, campaign.id, 'stats'],
    queryFn: () => getPopupCampaignStats(installation.id, campaign.id),
  });
  const leads = useQuery({
    queryKey: ['engage', 'website', 'popup-campaigns', installation.id, campaign.id, 'leads'],
    queryFn: () => listPopupLeads(installation.id, campaign.id),
  });

  return (
    <div className="space-y-4 rounded-lg border border-app-border bg-app-card p-4" data-testid="popup-results">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-app-text">Results — {campaign.name}</p>
        <Button onClick={onClose} testId="popup-results-close">Close</Button>
      </div>

      {stats.isPending && <div className="h-16 animate-pulse rounded-lg bg-app-muted/15" aria-busy="true" data-testid="popup-results-stats-loading" />}
      {stats.isError && <ErrorLine error={stats.error} />}
      {stats.data && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="popup-results-stats">
          <StatTile label="Impressions" value={stats.data.impressions.toLocaleString()} />
          <StatTile label="Clicks" value={stats.data.clicks.toLocaleString()} />
          <StatTile label="Leads" value={stats.data.leads.toLocaleString()} />
          <StatTile label="Conversion rate" value={`${(stats.data.conversionRate * 100).toFixed(1)}%`} />
        </div>
      )}

      <div>
        <p className="mb-2 text-xs font-medium text-app-muted">Captured leads</p>
        {leads.isPending && (
          <div className="space-y-2" aria-busy="true" data-testid="popup-results-leads-loading">
            {Array.from({ length: 2 }, (_, i) => <div key={i} className="h-10 animate-pulse rounded-lg bg-app-muted/15" />)}
          </div>
        )}
        {leads.isError && <ErrorLine error={leads.error} />}
        {leads.data && leads.data.length === 0 && <Empty>No leads captured yet.</Empty>}
        {leads.data && leads.data.length > 0 && (
          <div className="max-h-80 space-y-1 overflow-y-auto" data-testid="popup-results-leads">
            {leads.data.map((lead) => (
              <div key={lead.id} className="flex items-center justify-between gap-3 rounded border border-app-border px-2 py-1.5 text-xs" data-testid={`popup-lead-${lead.id}`}>
                <span className="min-w-0 truncate text-app-text">{fieldSummary(lead.fields)}</span>
                <span className="shrink-0 text-app-muted">{formatTime(lead.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
