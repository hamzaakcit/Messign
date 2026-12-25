import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { draftPopupWithAi, getBrandLook, type PopupCampaign, type WebsiteInstallation } from '../websiteApi';
import { briefProblem, reasonText } from '../copyDraftText';
import { ImagePropertyField } from './propertyControls';
import { brandLookKey } from '../WebsiteLook';
import { Button, ErrorLine, Field, Select, inputClass } from '../ui';

/**
 * "Write with AI" (WP 8K): a description becomes a draft campaign that opens in the editor. Nothing goes live from here.
 */

/** Why the server refused what the AI wrote, in words. */
export function aiProblemText(code: string): string {
  switch (code) {
    case 'number_not_in_brief': return 'The AI wrote a number that is not in your description. Write discounts, prices and dates in digits, then try again.';
    case 'coupon_not_in_brief': return 'The AI made up a discount code. Put the code in your description, or say that there is none.';
    case 'link_not_allowed': return 'The AI wrote a web address in the text. Put the address in the link field instead, then try again.';
    case 'markup_not_allowed': return 'The AI wrote code instead of plain text. Try again.';
    default: return reasonText(code);
  }
}

export function PopupAiForm({ installation, onCreated, onCancel }: {
  installation: WebsiteInstallation; onCreated: (campaign: PopupCampaign) => void; onCancel: () => void;
}): JSX.Element {
  const [brief, setBrief] = useState('');
  const [language, setLanguage] = useState<'tr' | 'en'>('tr');
  const [link, setLink] = useState('');
  const [picture, setPicture] = useState('');
  const brand = useQuery({ queryKey: brandLookKey(installation.id), queryFn: () => getBrandLook(installation.id) });
  const draft = useMutation({
    mutationFn: () => draftPopupWithAi(installation.id, { brief: brief.trim(), language, ...(link.trim() ? { link: link.trim() } : {}), ...(picture ? { imageUrl: picture } : {}) }),
    onSuccess: onCreated,
  });
  const problem = brief.trim() ? briefProblem(brief) : null;
  const reasons = (draft.error as { body?: { reasons?: unknown } } | null)?.body?.reasons;
  return (
    <div className="space-y-3 rounded-lg border border-app-border bg-app-card p-4" data-testid="popup-ai-form">
      <p className="text-sm text-app-muted">
        Describe the offer and, if you like, how it should look: colors, a style or a mood. The AI writes the text and chooses a layout, colors and a font. You get a draft to edit, and visitors see nothing until you publish and activate it. The description goes to the AI model, so leave out customer names and contact details.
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
      <ErrorLine error={draft.error} />
      {Array.isArray(reasons) && (
        <ul className="list-disc space-y-1 pl-5 text-sm text-app-text" data-testid="popup-ai-reasons">
          {reasons.map((code) => <li key={String(code)}>{aiProblemText(String(code))}</li>)}
        </ul>
      )}
      <div className="flex gap-2">
        <Button kind="primary" onClick={() => draft.mutate()} disabled={!brief.trim() || problem !== null || draft.isPending} testId="popup-ai-create">
          {draft.isPending ? 'Writing…' : 'Write a draft'}
        </Button>
        <Button onClick={onCancel} disabled={draft.isPending}>Cancel</Button>
      </div>
    </div>
  );
}
