import { useState } from 'react';
import type { PopupDesignDocument } from '../../../../sdk/src/popupSchema.js';
import { listPopupCampaignVersions, type PopupFormat, type PopupVersion } from '../websiteApi';
import { Button, ErrorLine, formatTime } from '../ui';
import { languageOf } from './FormatCanvas';
import { PopupThumbnail } from './PopupThumbnail';

/**
 * Every design of this pop-up that was published (PX-15, ADR-060). The server has always kept them; until now nobody could
 * see them. Bringing one back replaces what is in the editor, as one step that Undo takes back, and is saved like any
 * other change, with the same guard against two people saving at once (ADR-030). Visitors see it after the next publish.
 */
export function EarlierVersions({ installationId, campaignId, variantId, format, onBringBack }: {
  installationId: string; campaignId: string; variantId?: string; format: PopupFormat; onBringBack: (document: PopupDesignDocument) => void;
}): JSX.Element {
  const [versions, setVersions] = useState<PopupVersion[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [back, setBack] = useState<string | null>(null);

  async function load(): Promise<void> {
    setLoading(true); setError(null);
    try {
      // Another format has another frame around it, so its design would not fit here.
      setVersions((await listPopupCampaignVersions(installationId, campaignId, variantId)).filter((v) => v.publishedAt !== null && v.format === format));
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2 text-xs" data-testid="earlier-versions">
      <p className="text-app-muted">Every design you published is kept here. Drafts in between are not: use Undo for those while the editor is open.</p>
      {versions === null && <Button onClick={() => void load()} disabled={loading} testId="earlier-versions-load">{loading ? 'Loading…' : 'Show published versions'}</Button>}
      <ErrorLine error={error} />
      {versions?.length === 0 && <p className="text-app-text" data-testid="earlier-versions-none">Nothing was published yet.</p>}
      {versions?.map((v) => (
        <div key={v.id} className="space-y-1 rounded-md border border-app-border p-2" data-testid={`earlier-version-${v.version}`}>
          <PopupThumbnail format={v.format} designDocument={v.designDocument} device="desktop" language={languageOf(v.designDocument)} />
          <p className="text-app-text">Version {v.version}{v.isCurrent ? ' · published now' : ''}</p>
          <p className="text-app-muted">{formatTime(v.publishedAt)}</p>
          <Button onClick={() => { onBringBack(v.designDocument); setBack(v.id); }} testId={`earlier-version-use-${v.version}`}>Bring back</Button>
          <p role="status" className="text-app-text">{back === v.id && 'It is in the editor now. Undo takes it back. Visitors see it after you publish.'}</p>
        </div>
      ))}
    </div>
  );
}
