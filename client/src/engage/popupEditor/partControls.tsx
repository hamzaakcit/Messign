import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { inputClass } from '../ui';
import { checkWebsiteVideo } from '../websiteApi';
import { POPUP_ICONS } from '../../../../sdk/src/popupIcons.js';

/**
 * Controls for the components and pictures of PX-16 (ADR-061). The same two rules as in propertyControls.tsx: nothing
 * unfinished is ever written into the design, and "nothing chosen" takes the setting out instead of writing a default.
 */

const FOCUS_RING = 'focus:outline-none focus:ring-2 focus:ring-primary-500';

function Field({ label, htmlFor, onReset, children }: { label: string; htmlFor?: string; onReset?: () => void; children: React.ReactNode }): JSX.Element {
  return (
    <div className="block text-xs">
      <div className="flex items-center justify-between font-medium text-app-text">
        {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span>{label}</span>}
        {onReset && (
          <button type="button" onClick={onReset} title="Reset to default" aria-label={`Reset ${label} to default`} className={`rounded text-app-muted hover:text-app-text ${FOCUS_RING}`}>
            <RotateCcw className="h-3 w-3" />
          </button>
        )}
      </div>
      <div className="mt-1">{children}</div>
    </div>
  );
}

/** Stars, or none. The box stays empty until the shop types its own number: leaving it must never make one up. */
export function StarsPropertyField({ label, value, onCommit, testId }: { label: string; value: number | undefined; onCommit: (v: number | undefined) => void; testId: string }): JSX.Element {
  const shown = value === undefined ? '' : String(value);
  const [draft, setDraft] = useState(shown);
  const [wrong, setWrong] = useState(false);
  useEffect(() => { setDraft(shown); setWrong(false); }, [shown]);
  function commit(): void {
    const typed = draft.trim().replace(',', '.');
    const n = Math.round(Number(typed) * 10) / 10;
    const bad = typed !== '' && !(n >= 0.5 && n <= 5);
    setWrong(bad);
    if (bad) return;
    const next = typed === '' ? undefined : n;
    if (next !== value) onCommit(next);
    else setDraft(shown);
  }
  return (
    <Field label={label} htmlFor={testId}>
      <input
        id={testId} data-testid={testId} inputMode="decimal" value={draft} placeholder="For example 4.8" aria-invalid={wrong}
        onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        className={`${inputClass} ${wrong ? 'border-red-500' : ''}`}
      />
      {wrong && <p className="mt-1 text-[11px] text-red-600" role="alert">A number from 0.5 to 5, or leave it empty.</p>}
    </Field>
  );
}

export function IconPropertyField({ label, value, onCommit, testId }: { label: string; value: string; onCommit: (v: string) => void; testId: string }): JSX.Element {
  return (
    <Field label={label}>
      <div role="group" aria-label={label} data-testid={testId} className="grid grid-cols-6 gap-1">
        {Object.entries(POPUP_ICONS).map(([name, path]) => (
          <button
            key={name} type="button" aria-label={name} title={name} aria-pressed={value === name} onClick={() => onCommit(name)} data-testid={`${testId}-${name}`}
            className={`flex aspect-square items-center justify-center rounded-md border ${FOCUS_RING} ${value === name ? 'border-primary-500 bg-primary-500/15 text-primary-600' : 'border-app-border text-app-text hover:bg-app-muted/10'}`}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
          </button>
        ))}
      </div>
    </Field>
  );
}

const clamp = (n: number): number => Math.max(0, Math.min(100, Math.round(n)));

/** The point of a picture that stays in view when the picture is cut. Pressed with the mouse, or moved with the arrow keys. */
export function FocusPropertyField({ label, src, x, y, onCommit, onReset, testId }: {
  label: string; src: string; x: number; y: number; onCommit: (x: number, y: number) => void; onReset?: () => void; testId: string;
}): JSX.Element {
  if (!src) return <Field label={label}><p className="text-app-muted" data-testid={`${testId}-empty`}>Choose a picture first.</p></Field>;
  const STEPS: Record<string, [number, number]> = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] };
  return (
    <Field label={label} onReset={onReset}>
      <button
        type="button" data-testid={testId}
        aria-label={`${label}: ${x}% from the left, ${y}% from the top. Move it with the arrow keys.`}
        onClick={(e) => {
          if (e.detail === 0) return; // Enter or Space has no place in the picture
          const box = e.currentTarget.getBoundingClientRect();
          onCommit(clamp(((e.clientX - box.left) / box.width) * 100), clamp(((e.clientY - box.top) / box.height) * 100));
        }}
        onKeyDown={(e) => {
          const step = STEPS[e.key];
          if (!step) return;
          e.preventDefault();
          e.stopPropagation();
          onCommit(clamp(x + step[0]), clamp(y + step[1]));
        }}
        className={`relative inline-block max-w-full cursor-crosshair overflow-hidden rounded-md ${FOCUS_RING}`}
      >
        <img src={src} alt="" draggable={false} className="block max-h-40 max-w-full" />
        <span aria-hidden="true" className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_2px_rgba(0,0,0,0.6)]" style={{ left: `${x}%`, top: `${y}%` }} />
      </button>
    </Field>
  );
}

/** The address of a video or GIF. Our server looks at the file first, so a design never gets one that is too large or no video at all. */
export function VideoPropertyField({ label, value, installationId, onCommit, testId }: { label: string; value: string; installationId: string; onCommit: (v: string | undefined) => void; testId: string }): JSX.Element {
  const [draft, setDraft] = useState(value);
  const [state, setState] = useState<{ checking?: boolean; error?: string; size?: string; of?: string }>({});
  const asked = useRef('');
  useEffect(() => { setDraft(value); setState((s) => (s.of === value ? s : {})); }, [value]);
  async function commit(): Promise<void> {
    const typed = draft.trim();
    if (typed === value) { setState({}); return; }
    if (!typed) { onCommit(undefined); return; }
    const url = /^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`;
    asked.current = url;
    setDraft(url);
    setState({ checking: true });
    try {
      const file = await checkWebsiteVideo(installationId, url);
      if (asked.current !== url) return; // another address was typed in the meantime
      setState({ size: `${Math.max(0.1, file.sizeBytes / 1024 / 1024).toFixed(1)} MB`, of: url });
      onCommit(url);
    } catch (e) {
      if (asked.current === url) setState({ error: e instanceof Error ? e.message : 'The file could not be checked.' });
    }
  }
  return (
    <Field label={label} htmlFor={testId}>
      <input
        id={testId} data-testid={testId} value={draft} placeholder="https://shop.com/video.mp4" aria-invalid={!!state.error}
        onChange={(e) => { asked.current = ''; setDraft(e.target.value); setState({}); }} onBlur={() => { void commit(); }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        className={`${inputClass} ${state.error ? 'border-red-500' : ''}`}
      />
      <p className="mt-1 text-[11px]" role={state.error ? 'alert' : 'status'}>
        {state.checking && <span className="text-app-muted">Checking the file…</span>}
        {state.error && <span className="text-red-600">{state.error}</span>}
        {state.size && <span className="text-app-muted">File checked: {state.size}</span>}
      </p>
    </Field>
  );
}
