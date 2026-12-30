import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Loader2, Send, Sparkles, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import type { ContentItem } from '@/lib/marketingApi';
import { ROUTES } from '@/lib/routes';
import { fetchAPI } from '@/lib/apiCore';
import { useEngageReadOnly } from '@/engage/engageAccess';
import {
  usePublishStudioTemplateMutation,
  useReviseEmailMutation,
  type PublishStudioTemplateResponse,
} from '@/features/email-studio/hooks/useEmailStudioApi';

function isStudioDesign(design: ContentItem['body_design']): boolean {
  return Boolean(design && typeof design === 'object' && design.generatorSource === 'ai-email-studio');
}

function studioProjectId(content: ContentItem): string | null {
  const design = content.body_design;
  if (!isStudioDesign(design)) return null;
  const id = design!.ai_email_project_id;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

function engageTemplateId(content: ContentItem): string | null {
  const design = content.body_design;
  if (!design || typeof design !== 'object') return null;
  const id = design.engage_template_id;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

const QUICK_FIXES_TR: Array<{ label: string; prompt: string }> = [
  { label: 'Başlığı güçlendir', prompt: 'Konu satırını ve hero başlığını daha net ve çekici yap, geri kalanı koru.' },
  { label: 'Daha sade yap', prompt: 'Metni kısalt, daha sade ve okunabilir hale getir, düzeni bozma.' },
  { label: 'CTA büyüt', prompt: 'Ana CTA düğmesini daha belirgin ve büyük yap, metni net tut.' },
  { label: 'Daha sıcak ton', prompt: 'Tonu daha sıcak ve samimi yap, abartılı satış dilinden kaçın.' },
];

const QUICK_FIXES_EN: Array<{ label: string; prompt: string }> = [
  { label: 'Stronger headline', prompt: 'Strengthen the subject line and hero headline; keep the rest intact.' },
  { label: 'Make it simpler', prompt: 'Shorten the copy and make it clearer without changing the layout.' },
  { label: 'Bigger CTA', prompt: 'Make the primary CTA button larger and more obvious; keep wording clear.' },
  { label: 'Warmer tone', prompt: 'Warm the tone; avoid hard-sell language while keeping the offer clear.' },
];

/**
 * Studio-backed email content controls — HTML preview, simple revise chips, and send via Engage.
 * Never mounts Unlayer for these rows.
 */
export function ContentEmailStudioControls({
  content,
  onUpdated,
}: {
  content: ContentItem;
  onUpdated?: () => void | Promise<void>;
}): JSX.Element {
  const navigate = useNavigate();
  const projectId = studioProjectId(content);
  const existingTemplateId = engageTemplateId(content);
  const html = (content.body_html ?? '').trim();
  const language = content.body_design && typeof content.body_design === 'object'
    && content.body_design.language === 'tr'
    ? 'tr'
    : 'en';
  const chips = language === 'tr' ? QUICK_FIXES_TR : QUICK_FIXES_EN;
  const [customFix, setCustomFix] = useState('');

  const studioHref = projectId
    ? `${ROUTES.MARKETING_EMAIL_STUDIO}?projectId=${encodeURIComponent(projectId)}&contentId=${encodeURIComponent(content.id)}&returnTo=lucy&language=${language}`
    : ROUTES.MARKETING_EMAIL_STUDIO;

  const reviseMutation = useReviseEmailMutation();
  const publishMutation = usePublishStudioTemplateMutation();
  /** A member looks; an admin changes and publishes (the server refuses a member, too). */
  const readOnly = useEngageReadOnly();

  const busy = reviseMutation.isPending || publishMutation.isPending;

  const statusLabel = useMemo(() => {
    if (!html) return language === 'tr' ? 'Tasarım hazırlanıyor…' : 'Design in progress…';
    if (existingTemplateId) return language === 'tr' ? 'Gönderime hazır' : 'Ready to send';
    return language === 'tr' ? 'Taslak hazır' : 'Draft ready';
  }, [html, existingTemplateId, language]);

  const runFix = (prompt: string): void => {
    if (!projectId || !prompt.trim() || busy) return;
    reviseMutation.mutate(
      {
        projectId,
        prompt: prompt.trim(),
        language,
      },
      {
        onSuccess: () => {
          toast.success(language === 'tr' ? 'Düzeltme başladı — birazdan güncellenir.' : 'Revision started — it will refresh shortly.');
          void onUpdated?.();
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : 'Revision failed.');
        },
      },
    );
  };

  const prepareAndSend = (): void => {
    if (!projectId || busy) return;
    publishMutation.mutate(
      {
        projectId,
        ...(existingTemplateId ? { templateId: existingTemplateId } : {}),
      },
      {
        onSuccess: async (result: PublishStudioTemplateResponse) => {
          toast.success(
            language === 'tr'
              ? 'Engage şablonu hazır. Kampanya ekranına geçiliyor…'
              : 'Engage template ready. Opening the campaign wizard…',
          );
          void onUpdated?.();
          navigate(
            `${ROUTES.MARKETING}?engageTab=campaigns&engagePanel=campaign-new&templateId=${encodeURIComponent(result.templateId)}`,
          );
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : 'Could not publish template.');
        },
      },
    );
  };

  const refreshFromStudio = async (): Promise<void> => {
    if (!projectId || busy) return;
    try {
      await fetchAPI(`/engage/email-studio/projects/${projectId}/export-to-campaign`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      // Worker sync is primary; export confirms HTML exists. Caller reloads content.
      toast.success(language === 'tr' ? 'Önizleme yenilendi.' : 'Preview refreshed.');
      void onUpdated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not refresh.');
    }
  };

  return (
    <div className="space-y-4" data-testid="content-email-studio-controls">
      <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4">
        <div className="mb-1 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-medium text-zinc-800">
            <Sparkles className="h-4 w-4 text-amber-600" aria-hidden />
            Email Studio
          </div>
          <span className="text-[11px] text-zinc-500">{statusLabel}</span>
        </div>
        <p className="text-xs text-zinc-600">
          {readOnly ? (language === 'tr'
            ? 'Bu e-posta Messign Email Studio ile tasarlandı. Yalnızca bir yönetici değiştirebilir veya gönderime hazırlayabilir.'
            : 'This email was designed in Messign Email Studio. Only an admin can change it or prepare it for send.')
          : language === 'tr'
            ? 'Bu e-posta Messign Email Studio ile tasarlandı. Aşağıdan hızlı düzeltme yapabilir veya gönderime hazırlayabilirsiniz.'
            : 'This email was designed in Messign Email Studio. Use a quick fix below, or prepare it for send.'}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link
            to={studioHref}
            className="inline-flex items-center gap-1.5 rounded-md bg-zinc-900 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-800"
            data-testid="open-email-studio"
          >
            {language === 'tr' ? 'Stüdyoda aç' : 'Open studio'}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
          {html && projectId && !readOnly ? (
            <button
              type="button"
              disabled={busy}
              onClick={prepareAndSend}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
              data-testid="studio-prepare-send"
            >
              {publishMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              {language === 'tr' ? 'Gönderime hazırla' : 'Prepare to send'}
            </button>
          ) : null}
          {html ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void refreshFromStudio()}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
            >
              {language === 'tr' ? 'Yenile' : 'Refresh'}
            </button>
          ) : null}
        </div>
      </div>

      {html && projectId && !readOnly ? (
        <div className="rounded-lg border border-zinc-200 bg-white p-3" data-testid="studio-quick-fixes">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-zinc-500">
            {language === 'tr' ? 'Hızlı düzeltme' : 'Quick fixes'}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {chips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={busy}
                onClick={() => runFix(chip.prompt)}
                className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] text-zinc-700 hover:border-zinc-400 disabled:opacity-40"
              >
                {chip.label}
              </button>
            ))}
          </div>
          <form
            className="mt-2 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              runFix(customFix);
              setCustomFix('');
            }}
          >
            <input
              type="text"
              value={customFix}
              onChange={(e) => setCustomFix(e.target.value)}
              placeholder={language === 'tr' ? 'Örn. butonu kırmızı yap' : 'e.g. make the button red'}
              className="min-w-0 flex-1 rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs"
              disabled={busy}
            />
            <button
              type="submit"
              disabled={busy || customFix.trim().length < 12}
              className="inline-flex items-center gap-1 rounded-md bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-40"
            >
              {reviseMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
              {language === 'tr' ? 'Uygula' : 'Apply'}
            </button>
          </form>
        </div>
      ) : null}

      {html ? (
        <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
          <div className="border-b border-zinc-100 px-3 py-2 text-[10px] uppercase tracking-wider text-zinc-500">
            {language === 'tr' ? 'Önizleme' : 'Preview'}
          </div>
          <iframe
            title="Email HTML preview"
            sandbox=""
            srcDoc={html}
            className="h-[480px] w-full bg-white"
            data-testid="email-studio-html-preview"
          />
        </div>
      ) : (
        <p className="text-xs text-zinc-500" data-testid="email-studio-pending">
          {(content.body ?? '').trim()
            || (language === 'tr'
              ? 'Email Studio tasarımı hazırlanıyor. İlerlemeyi stüdyoda izleyebilirsiniz.'
              : 'Design is generating in Email Studio. Open the studio to watch progress.')}
        </p>
      )}
    </div>
  );
}

/** True when content was created via AI Email Studio (not Unlayer/VA2). */
export function isAiEmailStudioContent(content: ContentItem): boolean {
  return isStudioDesign(content.body_design);
}
