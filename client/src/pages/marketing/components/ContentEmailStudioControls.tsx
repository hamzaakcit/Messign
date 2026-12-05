import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import type { ContentItem } from '@/lib/marketingApi';
import { ROUTES } from '@/lib/routes';

function isStudioDesign(design: ContentItem['body_design']): boolean {
  return Boolean(design && typeof design === 'object' && design.generatorSource === 'ai-email-studio');
}

function studioProjectId(content: ContentItem): string | null {
  const design = content.body_design;
  if (!isStudioDesign(design)) return null;
  const id = design!.ai_email_project_id;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

/**
 * Studio-backed email content controls — HTML preview + deep link into AI Email Studio.
 * Never mounts Unlayer for these rows.
 */
export function ContentEmailStudioControls({
  content,
}: {
  content: ContentItem;
  onUpdated?: () => void | Promise<void>;
}): JSX.Element {
  const projectId = studioProjectId(content);
  const html = (content.body_html ?? '').trim();
  const studioHref = projectId
    ? `${ROUTES.MARKETING_EMAIL_STUDIO}?projectId=${encodeURIComponent(projectId)}&contentId=${encodeURIComponent(content.id)}&returnTo=lucy`
    : ROUTES.MARKETING_EMAIL_STUDIO;

  return (
    <div className="space-y-4" data-testid="content-email-studio-controls">
      <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4">
        <div className="mb-2 flex items-center gap-2 text-sm font-medium text-zinc-800">
          <Sparkles className="h-4 w-4 text-amber-600" aria-hidden />
          AI Email Studio
        </div>
        <p className="text-xs text-zinc-600">
          This email is designed in Messign Email Studio (React Email). Unlayer is not used for this draft.
        </p>
        <Link
          to={studioHref}
          className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-zinc-900 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-800"
          data-testid="open-email-studio"
        >
          Open in Email Studio
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>

      {html ? (
        <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
          <div className="border-b border-zinc-100 px-3 py-2 text-[10px] uppercase tracking-wider text-zinc-500">
            Compiled HTML preview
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
          {(content.body ?? '').trim() || 'Design is generating in Email Studio. Open the studio to watch progress.'}
        </p>
      )}
    </div>
  );
}

/** True when content was created via AI Email Studio (not Unlayer/VA2). */
export function isAiEmailStudioContent(content: ContentItem): boolean {
  return isStudioDesign(content.body_design);
}
