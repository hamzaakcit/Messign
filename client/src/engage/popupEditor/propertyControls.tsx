import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { inputClass, selectClass } from '../ui';

// 8D.4G convention (see LayersPanel.tsx's own buttons) — every clickable control in this module gets a
// visible focus ring, audited and applied here for the responsive-override reset/segmented controls (8D.5H).
const FOCUS_RING = 'focus:outline-none focus:ring-2 focus:ring-primary-500';
// Same, but for a button sitting inside an `overflow-hidden` row (e.g. a segmented control's shared
// border) — an outer ring would be clipped at the row's own edge, so it's drawn inset instead.
const FOCUS_RING_INSET = 'focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-inset';

/**
 * Shared property-editing controls (Phase 8D.3B). Every control here follows the same two rules the
 * architecture audit (phase-8d3a-architecture-audit.md §3) set out:
 *
 *   1. Never persist an invalid or mid-edit value. A control that can be typed into (text/number/url)
 *      keeps its own local, uncommitted string state and only calls `onCommit` once the value parses to
 *      something the field's own validator accepts — so clearing a numeric box while retyping a number
 *      never writes NaN or "" into the canonical document, and a half-typed URL never reaches the canvas.
 *   2. Resetting to default removes the key rather than writing the default value back in, mirroring the
 *      schema's own "absent means default" convention (the same one `craftSchema.ts` already uses for an
 *      empty container's `children`) — a freshly reset property is indistinguishable from one never set.
 */

function FieldShell({ label, onReset, children }: { label: string; onReset?: () => void; children: React.ReactNode }): JSX.Element {
  return (
    <label className="block text-xs">
      <span className="flex items-center justify-between font-medium text-app-text">
        {label}
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            title="Reset to default"
            aria-label={`Reset ${label} to default`}
            className={`rounded text-app-muted hover:text-app-text ${FOCUS_RING}`}
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        )}
      </span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

/** `pattern`/`patternHint`: when given, a draft that doesn't match is never written via `onCommit` and
 * stays visible with an inline error until the user fixes it or navigates away — used for the few text
 * props the server's zod shape constrains with a regex (`coupon_code.code`, field names) rather than
 * just a length cap. Deliberately does not revert the draft on invalid blur (unlike `UrlPropertyField`):
 * reverting *and* leaving the error visible are mutually exclusive once `valid` is recomputed from the
 * now-reverted draft on the next render, so the two cannot both be true at once — showing the user what
 * they typed, with the reason it didn't save, is the more useful of the two. */
export function TextPropertyField({
  label, value, onCommit, onReset, maxLength, placeholder, pattern, patternHint, testId,
}: {
  label: string; value: string; onCommit: (v: string) => void; onReset?: () => void;
  maxLength?: number; placeholder?: string; pattern?: RegExp; patternHint?: string; testId?: string;
}): JSX.Element {
  const [draft, setDraft] = useState(value);
  const [touched, setTouched] = useState(false);
  useEffect(() => setDraft(value), [value]);
  const valid = !pattern || draft.length === 0 || pattern.test(draft);
  return (
    <FieldShell label={label} onReset={onReset}>
      <input
        value={draft}
        placeholder={placeholder}
        maxLength={maxLength}
        data-testid={testId}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          setTouched(true);
          if (valid && draft !== value) onCommit(draft);
        }}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
        className={`${inputClass} ${touched && !valid ? 'border-red-500' : ''}`}
      />
      {touched && !valid && patternHint && <p className="mt-1 text-[11px] text-red-600" role="alert">{patternHint}</p>}
    </FieldShell>
  );
}

export function MultilinePropertyField({
  label, value, onCommit, onReset, maxLength, testId,
}: {
  label: string; value: string; onCommit: (v: string) => void; onReset?: () => void; maxLength?: number; testId?: string;
}): JSX.Element {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <FieldShell label={label} onReset={onReset}>
      <textarea
        value={draft}
        maxLength={maxLength}
        data-testid={testId}
        rows={3}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => { if (draft !== value) onCommit(draft); }}
        className={`${inputClass} resize-none`}
      />
    </FieldShell>
  );
}

/** A number field never commits NaN or an out-of-range value — an invalid draft simply does not call
 * `onCommit`, and the input snaps back to the last valid committed value on blur. */
export function NumberPropertyField({
  label, value, onCommit, onReset, min, max, step = 1, testId,
}: {
  label: string; value: number; onCommit: (v: number) => void; onReset?: () => void; min: number; max: number; step?: number; testId?: string;
}): JSX.Element {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  function commit(): void {
    const n = Number(draft);
    if (draft.trim() === '' || !Number.isFinite(n)) { setDraft(String(value)); return; }
    const clamped = Math.max(min, Math.min(max, n));
    setDraft(String(clamped));
    if (clamped !== value) onCommit(clamped);
  }
  return (
    <FieldShell label={label} onReset={onReset}>
      <input
        type="number"
        value={draft}
        min={min}
        max={max}
        step={step}
        data-testid={testId}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
        className={inputClass}
      />
    </FieldShell>
  );
}

export function SelectPropertyField<T extends string>({
  label, value, options, onCommit, onReset, testId,
}: {
  label: string; value: T; options: ReadonlyArray<{ value: T; label: string }>; onCommit: (v: T) => void; onReset?: () => void; testId?: string;
}): JSX.Element {
  return (
    <FieldShell label={label} onReset={onReset}>
      <select value={value} onChange={(e) => onCommit(e.target.value as T)} data-testid={testId} className={selectClass}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </FieldShell>
  );
}

/** A small button-row choice — used for alignment, button style and similar short enums where a dropdown
 * would be slower to scan than three or four visible options (spec §4's "segmented control"). */
export function SegmentedPropertyField<T extends string>({
  label, value, options, onCommit, onReset, testId,
}: {
  label: string; value: T; options: ReadonlyArray<{ value: T; label: string }>; onCommit: (v: T) => void; onReset?: () => void; testId?: string;
}): JSX.Element {
  return (
    <FieldShell label={label} onReset={onReset}>
      <div role="group" aria-label={label} className="flex overflow-hidden rounded-md border border-app-border" data-testid={testId}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onCommit(o.value)}
            data-testid={testId ? `${testId}-${o.value}` : undefined}
            className={`flex-1 px-2 py-1 text-xs ${FOCUS_RING_INSET} ${value === o.value ? 'bg-primary-500/15 text-primary-600' : 'text-app-muted hover:bg-app-muted/10'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </FieldShell>
  );
}

/** `onReset` is optional and additive (Phase 8D.5C needed it for the responsive-override "hidden"
 * toggle, which must be resettable to "no override" rather than stuck at true/false) — every existing
 * caller that omits it keeps rendering exactly as before. */
export function TogglePropertyField({
  label, value, onCommit, onReset, testId,
}: {
  label: string; value: boolean; onCommit: (v: boolean) => void; onReset?: () => void; testId?: string;
}): JSX.Element {
  return (
    <div className="flex items-center justify-between text-xs font-medium text-app-text">
      <label className="flex flex-1 items-center justify-between gap-2">
        {label}
        <input type="checkbox" checked={value} onChange={(e) => onCommit(e.target.checked)} data-testid={testId} className="h-4 w-4" />
      </label>
      {onReset && (
        <button
          type="button"
          onClick={onReset}
          title="Reset to default"
          aria-label={`Reset ${label} to default`}
          className={`ml-2 rounded text-app-muted hover:text-app-text ${FOCUS_RING}`}
        >
          <RotateCcw className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

/** Native `<input type="color">` always yields a well-formed `#rrggbb` string, so there is no invalid
 * intermediate state to guard against the way the numeric/URL fields do — the browser's own color picker
 * UI cannot produce anything the schema's `hexColor` regex would reject. */
export function ColorPropertyField({
  label, value, onCommit, onReset, testId,
}: {
  label: string; value: string | undefined; onCommit: (v: string) => void; onReset?: () => void; testId?: string;
}): JSX.Element {
  const current = value && HEX_RE.test(value) ? value : '#000000';
  return (
    <FieldShell label={label} onReset={onReset}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={current}
          onChange={(e) => onCommit(e.target.value)}
          data-testid={testId}
          className="h-7 w-10 cursor-pointer rounded border border-app-border bg-transparent p-0"
        />
        <span className="font-mono text-xs text-app-muted">{value ?? 'default'}</span>
      </div>
    </FieldShell>
  );
}

/** A URL field never commits a value the renderer would reject — `isSafeHttpUrl`'s rule (http/https only,
 * ≤2000 chars) is checked locally before `onCommit`, mirroring (not replacing) the server's own check. An
 * invalid draft shows an inline error and is never written to the canonical document. */
export function UrlPropertyField({
  label, value, onCommit, onReset, testId,
}: {
  label: string; value: string; onCommit: (v: string) => void; onReset?: () => void; testId?: string;
}): JSX.Element {
  const [draft, setDraft] = useState(value);
  const [touched, setTouched] = useState(false);
  useEffect(() => setDraft(value), [value]);
  const valid = isSafeHttpUrlLocal(draft);
  return (
    <FieldShell label={label} onReset={onReset}>
      <input
        value={draft}
        placeholder="https://example.com"
        data-testid={testId}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          setTouched(true);
          if (valid && draft !== value) onCommit(draft);
          else if (!valid) setDraft(value);
        }}
        className={`${inputClass} ${touched && !valid ? 'border-red-500' : ''}`}
      />
      {touched && !valid && <p className="mt-1 text-[11px] text-red-600" role="alert">Must be an http(s) URL.</p>}
    </FieldShell>
  );
}

/** `countdown.endsAt` is a required `z.string().datetime()` — an ISO-8601 UTC instant. The browser's
 * `datetime-local` input works in the visitor's local wall-clock time with no timezone in the value, so
 * this control converts in both directions rather than storing the local-time string directly; a draft
 * that fails to parse as a real instant never commits, matching the other validating controls here. */
export function DateTimePropertyField({
  label, value, onCommit, onReset, testId,
}: {
  label: string; value: string; onCommit: (v: string) => void; onReset?: () => void; testId?: string;
}): JSX.Element {
  const toLocalInput = (iso: string): string => {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return '';
    const d = new Date(ms);
    const pad = (n: number): string => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const [draft, setDraft] = useState(toLocalInput(value));
  useEffect(() => setDraft(toLocalInput(value)), [value]);
  function commit(): void {
    const ms = Date.parse(draft);
    if (!Number.isFinite(ms)) { setDraft(toLocalInput(value)); return; }
    const iso = new Date(ms).toISOString();
    if (iso !== value) onCommit(iso);
  }
  return (
    <FieldShell label={label} onReset={onReset}>
      <input
        type="datetime-local"
        value={draft}
        data-testid={testId}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        className={inputClass}
      />
    </FieldShell>
  );
}

function isSafeHttpUrlLocal(value: string): boolean {
  if (value.length === 0 || value.length > 2000) return false;
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function PropertyGroup({ title, children }: { title: string; children: React.ReactNode }): JSX.Element {
  return (
    <div className="space-y-2 border-t border-app-border pt-3 first:border-t-0 first:pt-0">
      <p className="text-xs font-semibold uppercase tracking-wide text-app-muted">{title}</p>
      <div className="space-y-2">{children}</div>
    </div>
  );
}
