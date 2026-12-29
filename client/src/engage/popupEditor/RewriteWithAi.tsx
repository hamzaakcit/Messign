import { useState } from 'react';
import { rewritePopupWordsWithAi } from '../websiteApi';
import { Button, Select, inputClass } from '../ui';
import { AiProblem } from './AiProblem';

/**
 * Other words for one heading, text or button in the editor (PX-15, ADR-060). The server sends back words and nothing
 * else, and only "Use it" puts them into the design, as one step that Undo takes back.
 */

/** Which property holds the words, and how long they may be for the server. */
export const REWRITABLE = {
  heading: { key: 'text', name: 'heading', max: 150 }, text: { key: 'text', name: 'text', max: 500 }, button: { key: 'label', name: 'button', max: 60 },
} as const;
export type RewritableType = keyof typeof REWRITABLE;
export const isRewritable = (type: string): type is RewritableType => Object.prototype.hasOwnProperty.call(REWRITABLE, type);

export function RewriteWithAi({ installationId, type, words, around, language, onUse }: {
  installationId: string; type: RewritableType; words: string;
  /** What the rest of the pop-up says, read at the moment of the request. */
  around: () => string;
  /** A guess from the words: Turkish without a Turkish letter looks like English, so it can be changed here. */
  language: () => 'tr' | 'en'; onUse: (words: string) => void;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const [inLanguage, setInLanguage] = useState<'tr' | 'en'>('tr');
  const [wish, setWish] = useState('');
  const [tried, setTried] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [same, setSame] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const { name, max } = REWRITABLE[type];
  const now = words.trim();
  const problem = now === '' ? `Write a first ${name} above, then the AI can suggest another.` : now.length > max ? `The AI can rewrite up to ${max} characters. Shorten this ${name} first.` : null;

  async function ask(): Promise<void> {
    setBusy(true); setError(null); setSame(false);
    try {
      const r = await rewritePopupWordsWithAi(installationId, { language: inLanguage, piece: type, words: now, around: around(), wish: wish.trim(), useVoice: true });
      if (r.unchanged) setSame(true);
      else setTried((before) => [r.words, ...before.filter((w) => w !== r.words)]);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  if (!open) return <Button onClick={() => { setInLanguage(language()); setOpen(true); }} testId="rewrite-open">Rewrite with AI</Button>;
  return (
    <div className="space-y-2 rounded-md border border-app-border p-3 text-xs" data-testid="rewrite-with-ai">
      <p className="font-medium text-app-text">Rewrite this {name} with AI</p>
      <p className="text-app-muted">The AI reads the words of this pop-up and, for the tone, lines you published before. Only this {name} can change, and only when you press Use it.</p>
      <label className="block">
        <span className="text-app-text">What should be different? (optional)</span>
        <input className={`${inputClass} mt-1`} value={wish} maxLength={300} onChange={(e) => setWish(e.target.value)} placeholder="Shorter, and more personal" data-testid="rewrite-wish" />
      </label>
      <Select value={inLanguage} onChange={setInLanguage} ariaLabel="Language of the new words" testId="rewrite-language"
        options={[{ value: 'tr', label: 'In Turkish' }, { value: 'en', label: 'In English' }]} />
      {problem && <p className="text-app-text" data-testid="rewrite-problem">{problem}</p>}
      <div className="flex gap-2">
        <Button onClick={() => void ask()} disabled={busy || problem !== null} testId="rewrite-ask">{busy ? 'Writing…' : tried.length > 0 ? 'Another one' : 'Suggest'}</Button>
        <Button onClick={() => setOpen(false)} disabled={busy} testId="rewrite-close">Close</Button>
      </div>
      <div role="status">{same && <p className="text-app-text">The AI had nothing better. Say what should be different.</p>}</div>
      <AiProblem error={error} />
      {tried.length > 0 && (
        <ul className="space-y-1.5">
          {tried.map((text) => (
            <li key={text} className="space-y-1 rounded-md bg-app-muted/10 p-2" data-testid="rewrite-suggestion">
              <p className="text-sm text-app-text" lang={inLanguage}>{text}</p>
              {text === now ? <p className="text-app-muted">In use</p> : <button type="button" onClick={() => onUse(text)} className="font-medium text-app-text underline underline-offset-2" data-testid="rewrite-use">Use it</button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
