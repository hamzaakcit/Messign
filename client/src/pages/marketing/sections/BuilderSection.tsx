import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { DoraInsightBar } from '@/components/dora/DoraInsightBar';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { SlideOverPanel } from '@/components/ui/SlideOverPanel';
import { Badge } from '@/components/ui/Badge';
import { useAuthStore } from '@/stores/authStore';
import { marketingAPI, type EmailCampaign } from '@/lib/marketingApi';
import { ROUTES } from '@/lib/routes';
import { UnlayerEditor, type UnlayerEditorHandle } from '../components/UnlayerEditor';
import { CampaignMetricsPanel } from '../components/CampaignMetricsPanel';
import { MarketingReadOnlyNote } from '../components/MarketingReadOnlyNote';
import { useCanWriteMarketing } from '../lib/marketingWrite';

type User = { id?: string; name?: string; email?: string } | null;

const inputClass =
  'w-full rounded-lg border border-app-border bg-app-card px-3 py-2 text-sm text-app-text focus:outline-none focus:ring-1 focus:ring-primary-500';

/** Email designs. Landing pages, popups and documents are not built from the marketing page (ADR-001, UX-D2). */
export function BuilderSection(): JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuthStore();
  const userId = user?.authUserId || user?.id || '';

  const [items, setItems] = useState<EmailCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<EmailCampaign | null>(null);
  const canWrite = useCanWriteMarketing();

  const fetchAll = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const emails = await marketingAPI.listEmailCampaigns(userId, { pageSize: '100' });
      setItems([...emails.data].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => { void fetchAll(); }, [fetchAll]);

  /** Deep-link from an email card: `/marketing/builder?type=email&open=<id>` */
  const openId = searchParams.get('open');
  useEffect(() => {
    if (!openId || items.length === 0 || loading) return;
    const found = items.find((i) => i.id === openId);
    if (!found) return;
    setSelected(found);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('open');
        return next;
      },
      { replace: true },
    );
  }, [openId, items, loading, setSearchParams]);

  const columns = useMemo<ColumnDef<EmailCampaign>[]>(() => [
    { key: 'name', header: 'Name', sortable: true, render: (_v, row) => <span className="font-medium text-app-text">{row.name}</span> },
    { key: 'subject', header: 'Subject', render: (v) => <span className="text-app-muted">{v ? String(v) : '—'}</span> },
    { key: 'status', header: 'Status', render: (v) => <Badge variant={String(v) === 'sent' ? 'green' : 'default'}>{String(v)}</Badge> },
    { key: 'updated_at', header: 'Updated', render: (v) => new Date(String(v)).toLocaleDateString() },
  ], []);

  return (
    <>
      <DoraInsightBar module="marketing" />

      {canWrite ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-sm text-app-muted">
            Edit campaigns in Unlayer, or generate production HTML in AI Email Studio and bring it back here.
          </p>
          <Link
            to={ROUTES.MARKETING_EMAIL_STUDIO}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1c1917] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#292524]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Open AI Email Studio
          </Link>
        </div>
      ) : (
        <MarketingReadOnlyNote className="mb-3" />
      )}

      <DataTable
        data={items}
        columns={columns}
        isLoading={loading}
        emptyMessage="No email designs yet."
        rowClassName={() => 'cursor-pointer'}
        onRowClick={(row) => setSelected(row)}
      />

      <SlideOverPanel isOpen={!!selected} onClose={() => setSelected(null)} title={canWrite ? 'Edit email' : 'Email'} width={1200}>
        {selected && !canWrite ? <EmailPreview item={selected} /> : null}
        {selected && canWrite && (
          <EmailDetailPanel
            item={selected}
            userId={userId}
            user={user}
            onClose={() => setSelected(null)}
            onUpdated={() => { setSelected(null); void fetchAll(); }}
          />
        )}
      </SlideOverPanel>
    </>
  );
}

/** A saved email for a role that may not change it. */
function EmailPreview({ item }: { item: EmailCampaign }): JSX.Element {
  return (
    <div className="space-y-3 p-6">
      <h2 className="text-lg font-semibold text-app-text">{item.name}</h2>
      <p className="text-sm text-app-muted">{item.subject || 'No subject'}</p>
      {item.body_html?.trim() ? (
        <iframe title="Email preview" sandbox="" srcDoc={item.body_html} className="h-[560px] w-full rounded-xl border border-app-border bg-white" />
      ) : (
        <p className="text-sm text-app-muted">This email has no design yet.</p>
      )}
    </div>
  );
}

function EmailDetailPanel({
  item,
  userId,
  user,
  onClose,
  onUpdated,
}: {
  item: EmailCampaign;
  userId: string;
  user: User;
  onClose: () => void;
  onUpdated: () => void;
}): JSX.Element {
  const editorRef = useRef<UnlayerEditorHandle>(null);
  const [saving, setSaving] = useState(false);
  const [meta, setMeta] = useState({
    name: item.name,
    subject: item.subject ?? '',
    from_name: item.from_name ?? '',
    from_email: item.from_email ?? '',
    recipient_count: String(item.recipient_count ?? 0),
  });
  const [bodyHtml, setBodyHtml] = useState(item.body_html ?? '');
  const [bodyDesign, setBodyDesign] = useState<Record<string, unknown> | null>(item.body_design ?? null);
  const isStudioCampaign = bodyDesign?.generatorSource === 'ai-email-studio';

  const handleSave = async () => {
    setSaving(true);
    try {
      let html = bodyHtml;
      let design = bodyDesign;
      // Never re-export Unlayer over Studio HTML — that clobbers the compiled design.
      if (!isStudioCampaign) {
        try {
          const exported = await editorRef.current?.exportNow();
          if (exported) { html = exported.html; design = exported.design; }
        } catch { /* editor not ready */ }
      }

      await marketingAPI.updateEmailCampaign(userId, item.id, {
        name: meta.name, subject: meta.subject, from_name: meta.from_name || null,
        from_email: meta.from_email || null, recipient_count: Number(meta.recipient_count || 0),
        body_html: html, body_design: design,
      });
      toast.success('Email saved.');
      onUpdated();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-2">
          <button type="button" onClick={onClose} aria-label="Back" className="text-app-muted hover:text-app-text"><ArrowLeft className="w-4 h-4" /></button>
          <h2 className="text-lg font-semibold text-app-text">{meta.name}</h2>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to={`${ROUTES.MARKETING_EMAIL_STUDIO}?campaignId=${encodeURIComponent(item.id)}&returnTo=builder`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-app-border px-3 py-2 text-sm font-medium text-app-text hover:bg-app-card"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Design with AI Studio
          </Link>
          <button type="button" disabled={saving} onClick={() => void handleSave()} className="px-3 py-2 rounded-lg text-sm font-medium bg-primary-500 text-app-text hover:bg-primary-600 disabled:opacity-50">
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-1 space-y-3 rounded-xl border border-app-border bg-app-surface-tertiary p-4">
          <h3 className="text-sm font-medium text-app-text">Details</h3>
          <div><label className="block text-xs text-app-muted mb-1">Name</label><input className={inputClass} value={meta.name} onChange={(e) => setMeta((m) => ({ ...m, name: e.target.value }))} /></div>
          <div><label className="block text-xs text-app-muted mb-1">Subject</label><input className={inputClass} value={meta.subject} onChange={(e) => setMeta((m) => ({ ...m, subject: e.target.value }))} /></div>
          <div><label className="block text-xs text-app-muted mb-1">From name</label><input className={inputClass} value={meta.from_name} onChange={(e) => setMeta((m) => ({ ...m, from_name: e.target.value }))} /></div>
          <div><label className="block text-xs text-app-muted mb-1">From email</label><input className={inputClass} value={meta.from_email} onChange={(e) => setMeta((m) => ({ ...m, from_email: e.target.value }))} /></div>
          <div><label className="block text-xs text-app-muted mb-1">Recipients</label><input className={inputClass} type="number" value={meta.recipient_count} onChange={(e) => setMeta((m) => ({ ...m, recipient_count: e.target.value }))} /></div>
          <CampaignMetricsPanel contentId={item.id} userId={userId} channel="email" subjectLine={meta.subject} />
        </div>

        <div className="lg:col-span-3 min-w-0">
          {isStudioCampaign ? (
            <div className="overflow-hidden rounded-xl border border-app-border bg-white" data-testid="builder-studio-html-preview">
              <div className="flex items-center justify-between border-b border-app-border bg-app-surface-tertiary px-3 py-2">
                <span className="text-[10px] uppercase tracking-wider text-app-muted">AI Email Studio HTML</span>
                <Link
                  to={`${ROUTES.MARKETING_EMAIL_STUDIO}?campaignId=${encodeURIComponent(item.id)}&projectId=${encodeURIComponent(String(bodyDesign?.ai_email_project_id ?? ''))}&returnTo=builder`}
                  className="text-xs font-medium text-primary-600 hover:underline"
                >
                  Open in Studio
                </Link>
              </div>
              {bodyHtml.trim() ? (
                <iframe title="Studio email preview" sandbox="" srcDoc={bodyHtml} className="h-[560px] w-full" />
              ) : (
                <p className="p-4 text-sm text-app-muted">No compiled HTML yet — open Email Studio to generate.</p>
              )}
            </div>
          ) : (
            <UnlayerEditor
              displayMode="email"
              ref={editorRef}
              editorKey={item.id}
              initialDesign={bodyDesign}
              initialHtml={bodyHtml}
              user={user ? { id: user.id, name: user.name, email: user.email } : undefined}
              onApply={({ html, design }) => { setBodyHtml(html); setBodyDesign(design); }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
