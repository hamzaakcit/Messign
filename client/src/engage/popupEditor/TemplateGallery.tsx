import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  createPopupCampaign, listPopupTemplates,
  type PopupCampaign, type PopupTemplate, type PopupTemplateCategory, type WebsiteInstallation,
} from '../websiteApi';
import { audienceLabel } from '../audienceBuilder';
import { Button, Empty, ErrorLine } from '../ui';
import { CAMPAIGN_FORMAT_LABELS, type EditorViewport } from './FormatCanvas';
import { frequencyLabel, startingFrequency, triggerLabel, triggerNote } from './PopupDisplaySettings';
import { PopupPreview } from './PopupPreview';
import { PopupThumbnail } from './PopupThumbnail';

/**
 * The ready-made pop-ups (Phase 8E, PX-05). Every card draws the pop-up with the website's own renderer, in the shop's
 * look, and says when it opens, for whom and how often. "Use this template" saves exactly that as a draft and opens it in
 * the editor.
 */

const CATEGORY_LABEL: Record<PopupTemplateCategory, string> = {
  acquisition: 'Win new customers',
  conversion: 'Sell more',
  engagement: 'News and launches',
  retention: 'Keep customers',
  occasions: 'Shopping days',
};
const CATEGORIES = ['all', ...Object.keys(CATEGORY_LABEL)] as Array<'all' | PopupTemplateCategory>;

function Choice<T extends string>({ label, value, options, onChange, testId }: {
  label: string; value: T; options: ReadonlyArray<readonly [T, string]>; onChange: (v: T) => void; testId: string;
}): JSX.Element {
  return (
    <div className="flex gap-1" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)} data-testid={`${testId}-${v}`}
          className={`rounded-md border px-2.5 py-1 text-xs font-medium ${value === v ? 'border-blue-600 text-app-text' : 'border-app-border text-app-muted hover:bg-app-muted/10'}`}>{text}</button>
      ))}
    </div>
  );
}

/** Each picture is a page of its own, so one is made only when its card comes into view. */
function PictureInView({ height, children }: { height: string; children: JSX.Element }): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen || !ref.current) return undefined;
    const observer = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) setSeen(true); }, { rootMargin: '300px' });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [seen]);
  return <div ref={ref}>{seen ? children : <div className={`rounded-md bg-app-muted/15 ${height}`} />}</div>;
}

function TemplateCard({ template, device, onUse, onLook, pending, disabled }: {
  template: PopupTemplate; device: 'desktop' | 'mobile'; onUse: () => void; onLook: () => void; pending: boolean; disabled: boolean;
}): JSX.Element {
  const trigger = template.trigger ?? { type: 'page_load' };
  const note = triggerNote(trigger);
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-lg border border-app-border bg-app-card p-3" data-testid={`template-card-${template.id}`}>
      <PictureInView height={device === 'mobile' ? 'aspect-[6/5]' : 'aspect-[13/10]'}>
        <PopupThumbnail format={template.format} designDocument={template.document} device={device} language={template.language} />
      </PictureInView>
      <div className="flex-1 space-y-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
          <p className="text-sm font-medium text-app-text">{template.name}</p>
          <p className="text-xs text-app-muted">{template.when ?? CAMPAIGN_FORMAT_LABELS[template.format]}</p>
        </div>
        <p className="text-xs text-app-muted">{template.description}</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-xs" data-testid={`template-settings-${template.id}`}>
          <dt className="text-app-muted">Opens</dt><dd className="text-app-text">{triggerLabel(trigger)}</dd>
          <dt className="text-app-muted">For</dt><dd className="text-app-text">{audienceLabel(template.audienceRule ?? { all: true })}</dd>
          <dt className="text-app-muted">Shown</dt><dd className="text-app-text">{frequencyLabel(template.frequencyCaps ?? startingFrequency(template.format))}</dd>
        </dl>
        {note && <p className="text-xs text-app-muted">{note}</p>}
        {template.check && <p className="text-xs text-app-text" data-testid={`template-check-${template.id}`}><span className="font-medium">Before you publish:</span> {template.check}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button kind="primary" onClick={onUse} disabled={disabled} testId={`template-use-${template.id}`}>{pending ? 'Creating…' : 'Use this template'}</Button>
        <Button onClick={onLook} testId={`template-look-${template.id}`}>Full size</Button>
      </div>
    </div>
  );
}

export function TemplateGallery({ installation, onCreated, onCancel }: {
  installation: WebsiteInstallation; onCreated: (campaign: PopupCampaign) => void; onCancel: () => void;
}): JSX.Element {
  const [category, setCategory] = useState<PopupTemplateCategory | 'all'>('all');
  const [language, setLanguage] = useState<'tr' | 'en'>('tr');
  const [colours, setColours] = useState<'shop' | 'template'>('shop');
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [open, setOpen] = useState<PopupTemplate | null>(null);
  const [viewport, setViewport] = useState<EditorViewport>('desktop');
  const templates = useQuery({
    queryKey: ['engage', 'website', 'popup-templates', installation.id, language, colours],
    queryFn: () => listPopupTemplates(installation.id, { language, colours }),
    placeholderData: (before) => before,
  });

  const create = useMutation({
    mutationFn: (template: PopupTemplate) => createPopupCampaign(installation.id, {
      name: template.when ? `${template.name} (${template.when})` : template.name, format: template.format, designDocument: template.document,
      useBrandLook: colours === 'shop', trigger: template.trigger, audienceRule: template.audienceRule,
      frequencyCaps: template.frequencyCaps ?? startingFrequency(template.format),
    }),
    onSuccess: onCreated,
  });

  const visible = (templates.data?.templates ?? []).filter((t) => category === 'all' || t.category === category);

  return (
    <div className="space-y-3 rounded-lg border border-app-border bg-app-card p-4" data-testid="popup-template-gallery">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-app-text">Choose a template</p>
          <p className="text-xs text-app-muted">You can change everything in the editor. Nobody sees it until you publish it.</p>
        </div>
        <Button onClick={onCancel} testId="template-gallery-cancel">Back</Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Goal">
          {CATEGORIES.map((c) => (
            <button
              key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)} data-testid={`template-category-${c}`}
              className={`rounded-full border px-2.5 py-1 text-xs font-medium ${category === c ? 'border-blue-600 bg-blue-600 text-white' : 'border-app-border text-app-muted hover:bg-app-muted/10'}`}
            >
              {c === 'all' ? 'All' : CATEGORY_LABEL[c]}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <Choice label="Language of the pop-ups" value={language} onChange={setLanguage} testId="template-language" options={[['tr', 'Turkish'], ['en', 'English']]} />
          {templates.data?.hasLook && <Choice label="Colours" value={colours} onChange={setColours} testId="template-colours" options={[['shop', 'Your look'], ['template', 'Template colours']]} />}
          <Choice label="Show as" value={device} onChange={setDevice} testId="template-device" options={[['desktop', 'Computer'], ['mobile', 'Phone']]} />
        </div>
      </div>

      <ErrorLine error={create.error} />

      {templates.isPending && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-3" aria-busy="true" aria-label="Loading templates" data-testid="template-gallery-loading">
          {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-72 animate-pulse rounded-lg bg-app-muted/15" />)}
        </div>
      )}
      {templates.isError && (
        <div className="space-y-2">
          <ErrorLine error={templates.error} />
          <Button onClick={() => void templates.refetch()} testId="template-gallery-retry">Try again</Button>
        </div>
      )}
      {templates.isSuccess && visible.length === 0 && <Empty>No templates in this category.</Empty>}
      {templates.isSuccess && visible.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-3" data-testid="template-gallery-grid">
          {visible.map((template) => (
            <TemplateCard
              key={template.id} template={template} device={device} onUse={() => create.mutate(template)} onLook={() => { setViewport(device); setOpen(template); }}
              pending={create.isPending && create.variables.id === template.id} disabled={create.isPending || templates.isPlaceholderData}
            />
          ))}
        </div>
      )}
      {open && <PopupPreview format={open.format} designDocument={open.document} language={open.language} viewport={viewport} onViewportChange={setViewport} onClose={() => setOpen(null)} />}
    </div>
  );
}
