import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { proposePushTexts, type PushText, type WebsiteInstallation } from './websiteApi';
import { briefProblem } from './copyDraftText';
import { AiProblem } from './popupEditor/AiProblem';
import { Button, Field, Select, inputClass } from './ui';

/** "Write with AI" for a push (PX-06): a description becomes three texts, and the chosen one goes into the form. */
export function PushAiTexts({ installation, two = false, onChoose, onClose }: {
  installation: WebsiteInstallation;
  /** The notification has two texts: each version can become either. */
  two?: boolean; onChoose: (text: PushText, as: 'a' | 'b') => void; onClose: () => void;
}): JSX.Element {
  const [brief, setBrief] = useState('');
  const [language, setLanguage] = useState<'tr' | 'en'>('tr');
  const texts = useMutation({ mutationFn: () => proposePushTexts(installation.id, { brief: brief.trim(), language }) });
  const problem = brief.trim() ? briefProblem(brief) : null;
  return (
    <div className="space-y-3 rounded-md border border-violet-400/60 bg-violet-500/5 p-3" data-testid="push-ai">
      <p className="text-sm text-app-muted">Say what you want to tell your subscribers. The AI writes three texts, you choose one and can change it. The description goes to the AI model, so leave out customer names and contact details.</p>
      <Field label="What is it about?">
        <textarea className={inputClass} rows={3} value={brief} onChange={(e) => setBrief(e.target.value)} data-testid="push-ai-brief"
          placeholder="20% off all novels until Sunday. Two buttons: novels and children's books." />
      </Field>
      {problem && <p className="text-xs text-app-muted">{problem}</p>}
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-36">
          <Field label="Language">
            <Select value={language} onChange={setLanguage} ariaLabel="Language of the notification" testId="push-ai-language" options={[{ value: 'tr', label: 'Turkish' }, { value: 'en', label: 'English' }]} />
          </Field>
        </div>
        <Button kind="primary" onClick={() => texts.mutate()} disabled={!brief.trim() || problem !== null || texts.isPending} testId="push-ai-write">
          {texts.isPending ? 'Writing…' : texts.data ? 'Write three others' : 'Write three texts'}
        </Button>
        <Button onClick={onClose} disabled={texts.isPending}>Close</Button>
      </div>
      <AiProblem error={texts.error} />
      {texts.data && (
        <ul className="grid gap-2 sm:grid-cols-3" data-testid="push-ai-versions">
          {texts.data.versions.map((v, i) => (
            <li key={i} className="flex flex-col gap-1 rounded-md border border-app-border bg-app-card p-3">
              <p className="break-words text-sm font-semibold text-app-text">{v.title}</p>
              <p className="break-words text-sm text-app-text">{v.body}</p>
              {v.buttons.length > 0 && <p className="text-xs text-app-muted">Buttons: {v.buttons.join(', ')}</p>}
              <div className="mt-auto flex flex-wrap gap-2 pt-2">
                <Button onClick={() => onChoose(v, 'a')} testId={`push-ai-use-${i}`}>{two ? 'Use as text A' : 'Use this text'}</Button>
                {two && <Button onClick={() => onChoose(v, 'b')} testId={`push-ai-use-b-${i}`}>Use as text B</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {texts.data && texts.data.leftOut > 0 && (
        <p className="text-xs text-app-muted">{texts.data.leftOut === 1 ? 'One text was' : `${texts.data.leftOut} texts were`} left out: too alike, or saying something your description does not.</p>
      )}
    </div>
  );
}
