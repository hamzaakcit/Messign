import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  createPopupCampaign, listPopupTemplates,
  type PopupCampaign, type PopupTemplate, type PopupTemplateCategory, type WebsiteInstallation,
} from '../websiteApi';
import { startingFrequency } from './PopupDisplaySettings';
import { Button, Empty, ErrorLine } from '../ui';
import { CAMPAIGN_FORMAT_LABELS } from './FormatCanvas';

/**
 * Phase 8E template gallery — lets an admin start a new pop-up campaign from a pre-built template instead
 * of a blank canvas. Picking a template just calls the same `createPopupCampaign` the blank-campaign form
 * uses, with `designDocument` set to the template's document (already its own `PopupDesignDocument`, so
 * the server validates it exactly like any hand-drafted campaign — there is no special "template mode").
 * The created campaign opens straight into the Craft.js editor so the admin can adjust copy, the coupon
 * code, the countdown deadline, etc. before publishing.
 */

const CATEGORY_LABEL: Record<PopupTemplateCategory, string> = {
  acquisition: 'Customer acquisition',
  conversion: 'Conversion optimization',
  engagement: 'Customer engagement',
  retention: 'Retention',
};
const CATEGORY_ORDER: PopupTemplateCategory[] = ['acquisition', 'conversion', 'engagement', 'retention'];

function TemplateCard({ template, onUse, pending }: { template: PopupTemplate; onUse: () => void; pending: boolean }): JSX.Element {
  return (
    <div className="flex flex-col justify-between gap-3 rounded-lg border border-app-border bg-app-card p-3" data-testid={`template-card-${template.id}`}>
      <div>
        <p className="text-sm font-medium text-app-text">{template.name}</p>
        <p className="mt-0.5 text-xs text-app-muted">{CAMPAIGN_FORMAT_LABELS[template.format]}</p>
        <p className="mt-1.5 text-xs text-app-muted">{template.description}</p>
      </div>
      <Button onClick={onUse} disabled={pending} testId={`template-use-${template.id}`}>
        {pending ? 'Creating…' : 'Use this template'}
      </Button>
    </div>
  );
}

export function TemplateGallery({ installation, onCreated, onCancel }: {
  installation: WebsiteInstallation; onCreated: (campaign: PopupCampaign) => void; onCancel: () => void;
}): JSX.Element {
  const [category, setCategory] = useState<PopupTemplateCategory | 'all'>('all');
  const templates = useQuery({ queryKey: ['engage', 'website', 'popup-templates'], queryFn: listPopupTemplates });
  const [pendingId, setPendingId] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: (template: PopupTemplate) => {
      setPendingId(template.id);
      return createPopupCampaign(installation.id, { name: template.name, format: template.format, designDocument: template.document, useBrandLook: true, frequencyCaps: startingFrequency(template.format), ...(template.trigger ? { trigger: template.trigger } : {}) });
    },
    onSuccess: onCreated,
    onSettled: () => setPendingId(null),
  });

  const visible = useMemo(() => {
    const all = templates.data ?? [];
    return category === 'all' ? all : all.filter((t) => t.category === category);
  }, [templates.data, category]);

  return (
    <div className="space-y-3 rounded-lg border border-app-border bg-app-card p-4" data-testid="popup-template-gallery">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-app-text">Choose a template</p>
        <Button onClick={onCancel} testId="template-gallery-cancel">Back</Button>
      </div>

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Template category">
        <button
          type="button" role="tab" aria-selected={category === 'all'} onClick={() => setCategory('all')}
          data-testid="template-category-all"
          className={`rounded-full border px-2.5 py-1 text-xs font-medium ${category === 'all' ? 'border-blue-600 bg-blue-600 text-white' : 'border-app-border text-app-muted hover:bg-app-muted/10'}`}
        >
          All
        </button>
        {CATEGORY_ORDER.map((c) => (
          <button
            key={c} type="button" role="tab" aria-selected={category === c} onClick={() => setCategory(c)}
            data-testid={`template-category-${c}`}
            className={`rounded-full border px-2.5 py-1 text-xs font-medium ${category === c ? 'border-blue-600 bg-blue-600 text-white' : 'border-app-border text-app-muted hover:bg-app-muted/10'}`}
          >
            {CATEGORY_LABEL[c]}
          </button>
        ))}
      </div>

      <ErrorLine error={create.error} />

      {templates.isPending && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading templates" data-testid="template-gallery-loading">
          {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-28 animate-pulse rounded-lg bg-app-muted/15" />)}
        </div>
      )}
      {templates.isError && (
        <div className="space-y-2">
          <ErrorLine error={templates.error} />
          <Button onClick={() => void templates.refetch()} testId="template-gallery-retry">Try again</Button>
        </div>
      )}
      {!templates.isPending && !templates.isError && visible.length === 0 && <Empty>No templates in this category.</Empty>}
      {!templates.isPending && !templates.isError && visible.length > 0 && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3" data-testid="template-gallery-grid">
          {visible.map((template) => (
            <TemplateCard key={template.id} template={template} onUse={() => create.mutate(template)} pending={pendingId === template.id} />
          ))}
        </div>
      )}
    </div>
  );
}
