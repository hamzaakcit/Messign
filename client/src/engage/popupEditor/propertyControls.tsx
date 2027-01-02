import { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, RotateCcw, Upload, X } from 'lucide-react';
import { inputClass, selectClass } from '../ui';
import { listWebsiteAssets, uploadWebsiteAsset, type WebsiteAsset } from '../websiteApi';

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
 *   1. Never persist an invalid value. A control that can be typed into keeps what was typed as its own state and only
 *      calls `onCommit` with something the field's own validator accepts — so clearing a numeric box while retyping a
 *      number never writes NaN or "" into the canonical document. Words and numbers are committed while they are typed, so
 *      that the design follows (PX-19, C7; the caller makes one undo step of it). An address or a date is not: half of one
 *      shows nothing, and waits until the field is left.
 *   2. Resetting to default removes the key rather than writing the default value back in, mirroring the
 *      schema's own "absent means default" convention (the same one `craftSchema.ts` already uses for an
 *      empty container's `children`) — a freshly reset property is indistinguishable from one never set.
 */

/** A browser passes a click on the words of a <label> on to its first control. Where that is a button, a click on the name
 * of a setting pressed "Reset", or the first of its choices, and the setting was lost (PX-19). */
function pressNothing(e: React.MouseEvent<HTMLLabelElement>): void {
  const target = e.target as HTMLElement;
  const onWords = !target.closest('button, input, select, textarea') && target.closest('label') === e.currentTarget;
  if (onWords && e.currentTarget.control instanceof HTMLButtonElement) e.preventDefault();
}

function FieldShell({ label, onReset, children }: { label: string; onReset?: () => void; children: React.ReactNode }): JSX.Element {
  return (
    <label className="block text-xs" onClick={pressNothing}>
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

/** What is being typed. Every valid state of it is passed on at once. While it is not valid, the design has the words from
 * before the visit to the field, and not whichever letter was deleted last. */
function useTyped(value: string, isValid: (typed: string) => boolean, onCommit: (v: string) => void): { draft: string; enter: () => void; type: (typed: string) => void } {
  const [draft, setDraft] = useState(value);
  const before = useRef(value);
  const sent = useRef(value);
  useEffect(() => {
    if (value === sent.current) return; // our own words coming back
    sent.current = value; before.current = value; setDraft(value);
  }, [value]);
  return {
    draft,
    enter: () => { before.current = value; },
    type: (typed) => {
      setDraft(typed);
      const next = isValid(typed) ? typed : before.current;
      if (next !== sent.current) { sent.current = next; onCommit(next); }
    },
  };
}

/** `pattern`/`patternHint`: when given, a draft that doesn't match is never written via `onCommit` and
 * stays visible with an inline error until the user fixes it or navigates away — used for the few text
 * props the server's zod shape constrains with a regex (`coupon_code.code`, field names) rather than
 * just a length cap. Deliberately does not revert the draft on invalid blur (unlike `UrlPropertyField`):
 * reverting *and* leaving the error visible are mutually exclusive once `valid` is recomputed from the
 * now-reverted draft on the next render, so the two cannot both be true at once — showing the user what
 * they typed, with the reason it didn't save, is the more useful of the two.
 *
 * `required`: the server refuses the whole design when this one is empty, so an empty draft is not written either
 * (PX-19, B3): it would stop every later save, of everything. */
const EMPTY_HINT = 'This cannot be empty. The last text stays until you write a new one.';
export function TextPropertyField({
  label, value, onCommit, onReset, maxLength, placeholder, pattern, patternHint, required, testId,
}: {
  required?: boolean;
  label: string; value: string; onCommit: (v: string) => void; onReset?: () => void;
  maxLength?: number; placeholder?: string; pattern?: RegExp; patternHint?: string; testId?: string;
}): JSX.Element {
  const isEmpty = (typed: string): boolean => required === true && typed.trim() === '';
  const isValid = (typed: string): boolean => !isEmpty(typed) && (!pattern || typed.length === 0 || pattern.test(typed));
  const { draft, enter, type } = useTyped(value, isValid, onCommit);
  const [touched, setTouched] = useState(false);
  const empty = isEmpty(draft);
  const valid = isValid(draft);
  const hint = empty ? EMPTY_HINT : patternHint;
  return (
    <FieldShell label={label} onReset={onReset}>
      <input
        value={draft}
        placeholder={placeholder}
        maxLength={maxLength}
        data-testid={testId}
        aria-invalid={touched && !valid}
        onFocus={enter}
        onChange={(e) => type(e.target.value)}
        onBlur={() => setTouched(true)}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
        className={`${inputClass} ${touched && !valid ? 'border-red-500' : ''}`}
      />
      {touched && !valid && hint && <p className="mt-1 text-[11px] text-red-600" role="alert">{hint}</p>}
    </FieldShell>
  );
}

export function MultilinePropertyField({
  label, value, onCommit, onReset, maxLength, required, testId,
}: {
  required?: boolean;
  label: string; value: string; onCommit: (v: string) => void; onReset?: () => void; maxLength?: number; testId?: string;
}): JSX.Element {
  const isEmpty = (typed: string): boolean => required === true && typed.trim() === '';
  const { draft, enter, type } = useTyped(value, (typed) => !isEmpty(typed), onCommit);
  const [touched, setTouched] = useState(false);
  const empty = isEmpty(draft);
  return (
    <FieldShell label={label} onReset={onReset}>
      <textarea
        value={draft}
        maxLength={maxLength}
        data-testid={testId}
        rows={3}
        onFocus={enter}
        onChange={(e) => type(e.target.value)}
        aria-invalid={touched && empty}
        onBlur={() => setTouched(true)}
        className={`${inputClass} resize-none ${touched && empty ? 'border-red-500' : ''}`}
      />
      {touched && empty && <p className="mt-1 text-[11px] text-red-600" role="alert">{EMPTY_HINT}</p>}
    </FieldShell>
  );
}

/** A number field never commits NaN or an out-of-range value. While it is typed, what is not yet a number in the range (the
 * "3" of "30") changes nothing. On leaving, the nearest number in the range counts, and for an empty box the number from
 * before. Without a `value` the box is empty and says `placeholder`. */
export function NumberPropertyField({
  label, value, onCommit, onReset, min, max, step = 1, placeholder, testId,
}: {
  label: string; value: number | undefined; onCommit: (v: number) => void; onReset?: () => void; min: number; max: number; step?: number;
  placeholder?: string; testId?: string;
}): JSX.Element {
  const [draft, setDraft] = useState(String(value ?? ''));
  const before = useRef(value);
  const sent = useRef(value);
  useEffect(() => {
    if (value === sent.current) return;
    sent.current = value; before.current = value; setDraft(String(value ?? ''));
  }, [value]);
  function send(n: number): void {
    if (n !== sent.current) { sent.current = n; onCommit(n); }
  }
  function type(typed: string): void {
    setDraft(typed);
    const n = Number(typed);
    if (typed.trim() !== '' && Number.isFinite(n) && n >= min && n <= max) send(n);
  }
  function leave(): void {
    const n = Number(draft);
    const last = draft.trim() === '' || !Number.isFinite(n) ? before.current ?? sent.current : Math.max(min, Math.min(max, n));
    setDraft(String(last ?? ''));
    if (last !== undefined) send(last);
  }
  return (
    <FieldShell label={label} onReset={onReset}>
      <input
        type="number"
        value={draft}
        min={min}
        max={max}
        step={step}
        placeholder={placeholder}
        data-testid={testId}
        onFocus={() => { before.current = value; }}
        onChange={(e) => type(e.target.value)}
        onBlur={leave}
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
 * would be slower to scan than three or four visible options (spec §4's "segmented control"). More than four do not fit
 * in one row of the panel and were cut off (PX-19, B4), so they stand in two columns. */
export function SegmentedPropertyField<T extends string>({
  label, value, options, onCommit, onReset, testId,
}: {
  label: string; value: T; options: ReadonlyArray<{ value: T; label: string }>; onCommit: (v: T) => void; onReset?: () => void; testId?: string;
}): JSX.Element {
  return (
    <FieldShell label={label} onReset={onReset}>
      <div role="group" aria-label={label} className={`overflow-hidden rounded-md border border-app-border ${options.length > 4 ? 'grid grid-cols-2' : 'flex'}`} data-testid={testId}>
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

/** The address to store for what a person typed, or null. "www.shop.com/sale" gets the https:// people leave out. */
export function fullAddress(typed: string): string | null {
  const words = typed.trim();
  const address = /^\/\//.test(words) ? `https:${words}`
    : /^[^\s/?#:@]+\.\p{L}[\p{L}\d-]+(:\d+)?([/?#]|$)/u.test(words) ? `https://${words}` : words;
  return isSafeHttpUrlLocal(address) ? address : null;
}

/** A URL field never commits a value the renderer would reject — `isSafeHttpUrl`'s rule (http/https only,
 * ≤2000 chars) is checked locally before `onCommit`, mirroring (not replacing) the server's own check. An
 * invalid draft is never written to the canonical document; it stays in the field with the reason, to be
 * corrected and not typed again (PX-19, B2). */
export function UrlPropertyField({
  label, value, onCommit, onReset, testId,
}: {
  label: string; value: string; onCommit: (v: string) => void; onReset?: () => void; testId?: string;
}): JSX.Element {
  const [draft, setDraft] = useState(value);
  const [touched, setTouched] = useState(false);
  useEffect(() => setDraft(value), [value]);
  const address = fullAddress(draft);
  return (
    <FieldShell label={label} onReset={onReset}>
      <input
        value={draft}
        placeholder="https://example.com"
        data-testid={testId}
        aria-invalid={touched && !address}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          setTouched(true);
          if (!address) return;
          setDraft(address);
          if (address !== value) onCommit(address);
        }}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
        className={`${inputClass} ${touched && !address ? 'border-red-500' : ''}`}
      />
      {touched && !address && (
        <p className="mt-1 text-[11px] text-red-600" role="alert">Write a full web address, like https://www.example.com/sale.{value ? ' The last one stays until then.' : ''}</p>
      )}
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

/**
 * Phase 8D.6C: a compact picker for the Image component's `src` — upload a new image, or reuse one
 * already uploaded to this installation, writing the resulting storage URL straight into the same `src`
 * field the plain URL field used before. No document-schema change: `popupSchema.ts`'s `imageSrc`
 * validator already accepts any safe http(s) URL, this one included. Assets are fetched lazily, only once
 * the picker is actually opened, and kept for the life of this field instance — the gallery is a
 * reuse-across-campaigns convenience, not a cache that needs to stay in sync with the server in real time.
 */
export function ImagePropertyField({
  label, value, installationId, onCommit, onReset, testId, valueText,
}: {
  label: string; value: string; installationId: string; onCommit: (v: string) => void; onReset?: () => void; testId?: string;
  /** Shown instead of the picture's address. */
  valueText?: string;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const [assets, setAssets] = useState<WebsiteAsset[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  useEffect(() => setPreviewFailed(false), [value]);

  function openPicker(): void {
    setOpen(true);
    setError(null);
    if (assets !== null || loading) return;
    setLoading(true);
    listWebsiteAssets(installationId)
      .then(setAssets)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load images.'))
      .finally(() => setLoading(false));
  }

  function choose(url: string): void {
    onCommit(url);
    setOpen(false);
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = e.target.files?.[0];
    e.target.value = ''; // lets the same file be re-selected later (e.g. after a failed upload)
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const asset = await uploadWebsiteAsset(installationId, file);
      setAssets((prev) => [asset, ...(prev ?? [])]);
      choose(asset.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <FieldShell label={label} onReset={onReset}>
      <div className="space-y-2">
        <button
          type="button"
          data-testid={testId}
          onClick={() => (open ? setOpen(false) : openPicker())}
          className={`flex w-full items-center gap-2 rounded-md border border-app-border p-1.5 text-left ${FOCUS_RING}`}
        >
          {value && !previewFailed ? (
            <img src={value} alt="" onError={() => setPreviewFailed(true)} className="h-8 w-8 shrink-0 rounded object-cover" />
          ) : (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-app-muted/10 text-app-muted">
              <ImageIcon className="h-4 w-4" />
            </span>
          )}
          <span className="min-w-0 flex-1 truncate text-xs text-app-text">{value ? valueText ?? value : 'No image selected'}</span>
        </button>

        {open && (
          <div className="space-y-2 rounded-md border border-app-border p-2" data-testid={testId ? `${testId}-picker` : undefined}>
            <label
              className={`flex items-center justify-center gap-1.5 rounded-md border border-dashed border-app-border py-2 text-xs text-app-muted hover:text-app-text ${uploading ? 'pointer-events-none opacity-60' : 'cursor-pointer'}`}
            >
              <Upload className="h-3.5 w-3.5" />
              {uploading ? 'Uploading…' : 'Upload image'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                disabled={uploading}
                onChange={(e) => { void handleUpload(e); }}
                data-testid={testId ? `${testId}-upload` : undefined}
              />
            </label>

            {error && <p className="text-[11px] text-red-600" role="alert">{error}</p>}

            {loading && <p className="text-[11px] text-app-muted">Loading images…</p>}
            {!loading && assets && assets.length > 0 && (
              <div className="grid grid-cols-4 gap-1.5" data-testid={testId ? `${testId}-gallery` : undefined}>
                {assets.map((asset) => (
                  <button
                    key={asset.url}
                    type="button"
                    // The field is a <label>: a browser passes this click on to its first button, which is by then "Reset" (PX-16).
                    onClick={(e) => { e.preventDefault(); choose(asset.url); }}
                    title={asset.name}
                    data-testid={testId ? `${testId}-asset-${asset.name}` : undefined}
                    className={`aspect-square overflow-hidden rounded ${FOCUS_RING} ${asset.url === value ? 'ring-2 ring-primary-500' : ''}`}
                  >
                    <img src={asset.url} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
            {!loading && assets && assets.length === 0 && (
              <p className="text-[11px] text-app-muted">No images uploaded yet for this installation.</p>
            )}

            <button
              type="button"
              onClick={() => setOpen(false)}
              className={`flex w-full items-center justify-center gap-1 rounded-md py-1 text-[11px] text-app-muted hover:text-app-text ${FOCUS_RING}`}
            >
              <X className="h-3 w-3" /> Close
            </button>
          </div>
        )}
      </div>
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
