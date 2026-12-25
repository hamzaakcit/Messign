import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { getBrandLook, proposePopupsWithAi, type AiPopupRequest, type PopupCampaign, type WebsiteInstallation } from '../websiteApi';
import { briefProblem } from '../copyDraftText';
import { AiProblem } from './AiProblem';
import { PopupAiVersions } from './PopupAiVersions';
import { ImagePropertyField } from './propertyControls';
import { brandLookKey } from '../WebsiteLook';
import { Button, Field, Select, inputClass } from '../ui';

/**
 * "Write with AI" (WP 8K, PX-04): a description becomes three versions to compare (PopupAiVersions.tsx), and the chosen one a
 * draft campaign that opens in the editor. Nothing goes live from here.
 */

export function PopupAiForm({ installation, onCreated, onCancel }: {
  installation: WebsiteInstallation; onCreated: (campaign: PopupCampaign) => void; onCancel: () => void;
}): JSX.Element {
  const [brief, setBrief] = useState('');
  const [language, setLanguage] = useState<'tr' | 'en'>('tr');
  const [link, setLink] = useState('');
  const [picture, setPicture] = useState('');
  const brand = useQuery({ queryKey: brandLookKey(installation.id), queryFn: () => getBrandLook(installation.id) });
  const versions = useMutation({ mutationFn: (request: AiPopupRequest) => proposePopupsWithAi(installation.id, request) });
  const problem = brief.trim() ? briefProblem(brief) : null;
  const ask = (): void => versions.mutate({ brief: brief.trim(), language, ...(link.trim() ? { link: link.trim() } : {}), ...(picture ? { imageUrl: picture } : {}) });
  if (versions.data) {
    return <PopupAiVersions installation={installation} request={versions.variables!} {...versions.data} onCreated={onCreated} onBack={() => versions.reset()} />;
  }
  return (
    <div className="space-y-3 rounded-lg border border-app-border bg-app-card p-4" data-testid="popup-ai-form">
      <p className="text-sm text-app-muted">
        Describe the offer and, if you like, how it should look: colors, a style or a mood. The AI makes three versions, and you choose one and change it in your own words. Visitors see nothing until you publish and activate it. The description goes to the AI model, so leave out customer names and contact details.
      </p>
      {brand.isSuccess && (
        <p className="text-sm text-app-text" data-testid="popup-ai-look">
          {brand.data ? 'It uses the look you saved for this website, unless you describe another one here.'
            : 'To start every pop-up in the look of your website, save it once in Setup, under Your look.'}
        </p>
      )}
      <Field label="What should the pop-up say and do?">
        <textarea
          className={inputClass} rows={4} value={brief} onChange={(e) => setBrief(e.target.value)} data-testid="popup-ai-brief"
          placeholder="10% off the first order with the code WELCOME10. Ask for the email address. Dark and elegant, with a gold button."
        />
      </Field>
      {problem && <p className="text-xs text-app-muted" data-testid="popup-ai-problem">{problem}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Language">
          <Select value={language} onChange={setLanguage} ariaLabel="Language of the pop-up" testId="popup-ai-language"
            options={[{ value: 'tr', label: 'Turkish' }, { value: 'en', label: 'English' }]} />
        </Field>
        <Field label="Page the button opens (optional)">
          <input className={inputClass} type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://shop.example/sale" data-testid="popup-ai-link" />
        </Field>
      </div>
      <ImagePropertyField
        label="Picture (optional). It goes into the design and is not sent to the AI model." value={picture} installationId={installation.id}
        onCommit={setPicture} onReset={picture ? () => setPicture('') : undefined} testId="popup-ai-picture"
      />
      <p className="text-xs text-app-muted">Without a page, the button closes the pop-up. In a pop-up with a form, the button sends the form.</p>
      <AiProblem error={versions.error} />
      <div className="flex gap-2">
        <Button kind="primary" onClick={() => ask()} disabled={!brief.trim() || problem !== null || versions.isPending} testId="popup-ai-create">
          {versions.isPending ? 'Making three versions…' : 'Make three versions'}
        </Button>
        <Button onClick={onCancel} disabled={versions.isPending}>Cancel</Button>
      </div>
    </div>
  );
}
