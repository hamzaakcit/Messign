import { useId, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import {
  Activity, AreaChart as AreaChartIcon, ArrowDownRight, ArrowUpRight, BarChart3, CalendarRange,
  LineChart as LineChartIcon, Minus, TrendingUp, Users, type LucideIcon,
} from 'lucide-react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { getWebsiteEventsStats, type EventsStatsView, type WebsiteInstallation } from './websiteApi';
import { Button, Empty, ErrorLine, Field, inputClass } from './ui';

/** Phase 6d: the events dashboard for one installation — daily volume by event type, with a date-range picker,
 * period-over-period deltas, and a toggleable chart. Reads only engage.website_event_daily_stats (Phase 6c). */

const MAX_RANGE_DAYS = 92;
/**
 * `push_delivered` means the push service accepted the send, not that the visitor's device displayed it
 * (website-push-browser-support.md's own "what this SDK does not promise") — the event name predates that
 * distinction being written down and stays as-is rather than renamed, which would silently break anyone
 * already querying engage.website_events by that name (Phase 7.1 decision: a backward-compatible label
 * fix here, not a schema change). `push_clicked` is new in 7.1.
 */
const EVENT_LABEL: Record<string, string> = {
  push_delivered: 'Push: accepted by service',
  push_clicked: 'Push: clicked',
};
function eventLabel(name: string): string {
  return EVENT_LABEL[name] ?? name;
}
type Preset = 7 | 14 | 30 | 90;
const PRESETS: Preset[] = [7, 14, 30, 90];
const MAX_SERIES = 7;
const OTHER_COLOR = '#94a3b8';
const PALETTE = ['#06b6d4', '#8b5cf6', '#f59e0b', '#10b981', '#f43f5e', '#3b82f6', '#ec4899'];
type ChartType = 'area' | 'bar' | 'line';

const countFormatter = new Intl.NumberFormat('en-US');
const compactFormatter = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
function formatCount(n: number): string {
  return n >= 100_000 ? compactFormatter.format(n) : countFormatter.format(n);
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}
function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
/** `YYYY-MM-DD` as a local-midnight Date; avoids `new Date(string)`'s UTC parsing, which would roll the
 * calendar day in either direction once shifted back to local time. */
function parseISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
}
function addDays(d: Date, n: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + n);
  return next;
}
function spanDays(from: string, to: string): number {
  return Math.round((parseISODate(to).getTime() - parseISODate(from).getTime()) / 86_400_000) + 1;
}
function rangeForPreset(p: Preset): { from: string; to: string } {
  const to = new Date();
  return { from: isoDate(addDays(to, -(p - 1))), to: isoDate(to) };
}
function previousRange(range: { from: string; to: string }): { from: string; to: string } {
  const span = spanDays(range.from, range.to);
  const prevTo = addDays(parseISODate(range.from), -1);
  return { from: isoDate(addDays(prevTo, -(span - 1))), to: isoDate(prevTo) };
}
function formatDayLabel(iso: string): string {
  return parseISODate(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

interface SeriesMeta { key: string; label: string; color: string; total: number; uniqueVisitors: number }
interface ChartPoint { date: string; label: string; total: number; [key: string]: number | string }
interface Built {
  data: ChartPoint[];
  series: SeriesMeta[];
  totalEvents: number;
  totalActivity: number;
  activeDays: number;
  rangeDays: number;
  ranked: Array<[string, { count: number; uniqueVisitors: number }]>;
}

function buildSeries(view: EventsStatsView): Built {
  const totals = new Map<string, { count: number; uniqueVisitors: number }>();
  for (const day of view.days) {
    for (const ev of day.events) {
      const t = totals.get(ev.name) ?? { count: 0, uniqueVisitors: 0 };
      t.count += ev.count;
      t.uniqueVisitors += ev.uniqueVisitors;
      totals.set(ev.name, t);
    }
  }
  const ranked = [...totals.entries()].sort((a, b) => b[1].count - a[1].count);
  const top = ranked.slice(0, MAX_SERIES);
  const overflow = ranked.slice(MAX_SERIES);
  const overflowNames = new Set(overflow.map(([name]) => name));
  const hasOther = overflow.length > 0;

  const series: SeriesMeta[] = top.map(([name, v], i) => ({ key: name, label: eventLabel(name), color: PALETTE[i % PALETTE.length]!, total: v.count, uniqueVisitors: v.uniqueVisitors }));
  if (hasOther) {
    const other = overflow.reduce((acc, [, v]) => ({ count: acc.count + v.count, uniqueVisitors: acc.uniqueVisitors + v.uniqueVisitors }), { count: 0, uniqueVisitors: 0 });
    series.push({ key: 'Other', label: 'Other', color: OTHER_COLOR, total: other.count, uniqueVisitors: other.uniqueVisitors });
  }

  const byDay = new Map(view.days.map((d) => [d.day, d]));
  const dates: string[] = [];
  for (let d = parseISODate(view.from), end = parseISODate(view.to); d <= end; d = addDays(d, 1)) dates.push(isoDate(d));

  const data: ChartPoint[] = dates.map((date) => {
    const point: ChartPoint = { date, label: formatDayLabel(date), total: 0 };
    for (const s of series) point[s.key] = 0;
    const day = byDay.get(date);
    if (day) {
      for (const ev of day.events) {
        const bucket = overflowNames.has(ev.name) ? 'Other' : ev.name;
        point[bucket] = (point[bucket] as number) + ev.count;
        point.total += ev.count;
      }
    }
    return point;
  });

  const totalEvents = ranked.reduce((sum, [, v]) => sum + v.count, 0);
  const totalActivity = ranked.reduce((sum, [, v]) => sum + v.uniqueVisitors, 0);
  return { data, series, totalEvents, totalActivity, activeDays: view.days.length, rangeDays: dates.length, ranked };
}

type Delta = { kind: 'new' } | { kind: 'change'; pct: number } | null;
function deltaOf(curr: number, prev: number): Delta {
  if (curr === 0 && prev === 0) return null;
  if (prev <= 0) return { kind: 'new' };
  return { kind: 'change', pct: Math.round(((curr - prev) / prev) * 100) };
}

function DeltaBadge({ delta }: { delta: Delta }): JSX.Element | null {
  if (!delta) return null;
  if (delta.kind === 'new') return <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700">New</span>;
  const { pct } = delta;
  const Icon = pct === 0 ? Minus : pct > 0 ? ArrowUpRight : ArrowDownRight;
  const tone = pct === 0 ? 'bg-app-muted/15 text-app-muted' : pct > 0 ? 'bg-emerald-500/15 text-emerald-700' : 'bg-red-500/15 text-red-600';
  return (
    <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-medium ${tone}`}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {pct === 0 ? 'Flat' : `${pct > 0 ? '+' : ''}${pct}%`}
    </span>
  );
}

function CountUp({ value, format }: { value: number; format: (n: number) => string }): JSX.Element {
  const reduce = useReducedMotion();
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => format(Math.round(v)));
  useMemo(() => {
    const controls = animate(mv, value, { duration: reduce ? 0 : 0.6, ease: 'easeOut' });
    return () => controls.stop();
    // Re-runs only when the target value changes; `mv`/`reduce` are stable for the component's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return <motion.span>{text}</motion.span>;
}

function KpiCard({ icon: Icon, label, value, sub, delta, index }: {
  icon: LucideIcon; label: string; value: ReactNode; sub?: ReactNode; delta?: Delta; index: number;
}): JSX.Element {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: reduce ? 0 : index * 0.06, ease: 'easeOut' }}
      className="rounded-lg border border-app-border bg-app-card p-4 transition-shadow hover:shadow-md"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-app-muted">
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          {label}
        </span>
        <DeltaBadge delta={delta ?? null} />
      </div>
      <div className="mt-2 text-2xl font-semibold text-app-text">{value}</div>
      {sub && <div className="mt-1 text-xs text-app-muted">{sub}</div>}
    </motion.div>
  );
}

function RangePicker({ preset, isCustom, rangeLabel, onPreset, customOpen, onToggleCustom, draft, onDraft, onApply, onCancel, error }: {
  preset: Preset; isCustom: boolean; rangeLabel: string; onPreset: (p: Preset) => void;
  customOpen: boolean; onToggleCustom: () => void; draft: { from: string; to: string }; onDraft: (d: { from: string; to: string }) => void;
  onApply: () => void; onCancel: () => void; error: string | null;
}): JSX.Element {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Date range" className="inline-flex rounded-md border border-app-border p-0.5">
          {PRESETS.map((p) => (
            <button key={p} type="button" aria-pressed={!isCustom && preset === p} data-testid={`range-${p}d`}
              onClick={() => onPreset(p)} className="relative z-10 rounded px-2.5 py-1 text-sm font-medium text-app-text">
              {!isCustom && preset === p && (
                <motion.span layoutId="range-pill" className="absolute inset-0 -z-10 rounded bg-violet-500/15" transition={{ type: 'spring', bounce: 0.2, duration: 0.4 }} />
              )}
              {p}D
            </button>
          ))}
          <button type="button" aria-pressed={isCustom} data-testid="range-custom" onClick={onToggleCustom}
            className="relative z-10 rounded px-2.5 py-1 text-sm font-medium text-app-text">
            {isCustom && <motion.span layoutId="range-pill" className="absolute inset-0 -z-10 rounded bg-violet-500/15" transition={{ type: 'spring', bounce: 0.2, duration: 0.4 }} />}
            Custom
          </button>
        </div>
        <span className="text-xs text-app-muted" data-testid="range-label">{rangeLabel}</span>
      </div>
      <AnimatePresence initial={false}>
        {customOpen && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="flex flex-wrap items-end gap-2 rounded-md border border-app-border bg-app-card p-3">
              <Field label="From"><input type="date" value={draft.from} onChange={(e) => onDraft({ ...draft, from: e.target.value })} data-testid="range-from" className={inputClass} /></Field>
              <Field label="To"><input type="date" value={draft.to} onChange={(e) => onDraft({ ...draft, to: e.target.value })} data-testid="range-to" className={inputClass} /></Field>
              <Button kind="primary" onClick={onApply} testId="range-apply">Apply</Button>
              <Button onClick={onCancel}>Cancel</Button>
            </div>
            {error && <p role="alert" className="mt-1 text-sm text-red-600">{error}</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const CHART_TYPES: Array<{ value: ChartType; icon: LucideIcon; label: string }> = [
  { value: 'area', icon: AreaChartIcon, label: 'Area' },
  { value: 'bar', icon: BarChart3, label: 'Bar' },
  { value: 'line', icon: LineChartIcon, label: 'Line' },
];

function ChartTypeToggle({ value, onChange }: { value: ChartType; onChange: (v: ChartType) => void }): JSX.Element {
  return (
    <div role="group" aria-label="Chart type" className="inline-flex rounded-md border border-app-border p-0.5">
      {CHART_TYPES.map(({ value: v, icon: Icon, label }) => (
        <button key={v} type="button" aria-pressed={value === v} aria-label={label} data-testid={`chart-type-${v}`}
          onClick={() => onChange(v)} className="relative z-10 rounded px-2 py-1 text-app-text">
          {value === v && <motion.span layoutId="chart-type-pill" className="absolute inset-0 -z-10 rounded bg-violet-500/15" transition={{ type: 'spring', bounce: 0.2, duration: 0.4 }} />}
          <Icon className="relative h-4 w-4" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

function Legend({ series, hidden, onToggle }: { series: SeriesMeta[]; hidden: ReadonlySet<string>; onToggle: (key: string) => void }): JSX.Element {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Toggle event types">
      {series.map((s) => {
        const off = hidden.has(s.key);
        return (
          <button key={s.key} type="button" aria-pressed={!off} data-testid={`legend-${s.key}`} onClick={() => onToggle(s.key)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-opacity ${off ? 'border-app-border text-app-muted opacity-50' : 'border-app-border text-app-text'}`}>
            <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
            {s.label}
          </button>
        );
      })}
    </div>
  );
}

function ChartTooltipContent({ active, payload, series }: {
  active?: boolean; payload?: Array<{ payload: ChartPoint }>; series: SeriesMeta[];
}): JSX.Element | null {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]!.payload;
  const rows = series.map((s) => ({ ...s, value: (point[s.key] as number) ?? 0 })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
  return (
    <div className="rounded-md border border-app-border bg-app-card p-2.5 text-xs shadow-lg">
      <p className="mb-1.5 font-medium text-app-text">{point.label}</p>
      {rows.length === 0 && <p className="text-app-muted">No events</p>}
      {rows.map((r) => (
        <div key={r.key} className="flex items-center justify-between gap-3 py-0.5">
          <span className="flex items-center gap-1.5 text-app-muted"><span className="h-2 w-2 rounded-full" style={{ background: r.color }} />{r.label}</span>
          <span className="font-medium text-app-text">{formatCount(r.value)}</span>
        </div>
      ))}
      <div className="mt-1 flex items-center justify-between gap-3 border-t border-app-border pt-1 font-medium text-app-text">
        <span>Total</span>
        <span>{formatCount(point.total)}</span>
      </div>
    </div>
  );
}

function buildChart(type: ChartType, data: ChartPoint[], series: SeriesMeta[], gradientId: string): JSX.Element {
  const axisStyle = { fontSize: 11, fill: 'var(--app-text-muted)' };
  const margin = { top: 4, right: 8, left: -16, bottom: 0 };
  if (type === 'bar') {
    return (
      <BarChart data={data} margin={margin}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" vertical={false} />
        <XAxis dataKey="label" tick={axisStyle} axisLine={{ stroke: 'var(--app-border)' }} tickLine={false} minTickGap={24} />
        <YAxis tick={axisStyle} axisLine={false} tickLine={false} width={40} />
        <Tooltip content={<ChartTooltipContent series={series} />} cursor={{ fill: 'var(--app-hover)' }} />
        {series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.label} stackId="events" fill={s.color} radius={[2, 2, 0, 0]} isAnimationActive animationDuration={500} />)}
      </BarChart>
    );
  }
  if (type === 'line') {
    return (
      <LineChart data={data} margin={margin}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" vertical={false} />
        <XAxis dataKey="label" tick={axisStyle} axisLine={{ stroke: 'var(--app-border)' }} tickLine={false} minTickGap={24} />
        <YAxis tick={axisStyle} axisLine={false} tickLine={false} width={40} />
        <Tooltip content={<ChartTooltipContent series={series} />} cursor={{ stroke: 'var(--app-border)' }} />
        {series.map((s) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={false} isAnimationActive animationDuration={500} />)}
      </LineChart>
    );
  }
  return (
    <AreaChart data={data} margin={margin}>
      <defs>
        {series.map((s) => (
          <linearGradient key={s.key} id={`${gradientId}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={s.color} stopOpacity={0.35} />
            <stop offset="95%" stopColor={s.color} stopOpacity={0.02} />
          </linearGradient>
        ))}
      </defs>
      <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" vertical={false} />
      <XAxis dataKey="label" tick={axisStyle} axisLine={{ stroke: 'var(--app-border)' }} tickLine={false} minTickGap={24} />
      <YAxis tick={axisStyle} axisLine={false} tickLine={false} width={40} />
      <Tooltip content={<ChartTooltipContent series={series} />} cursor={{ stroke: 'var(--app-border)' }} />
      {series.map((s) => (
        <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stackId="events" stroke={s.color} fill={`url(#${gradientId}-${s.key})`} strokeWidth={2} isAnimationActive animationDuration={500} />
      ))}
    </AreaChart>
  );
}

function TopEventsPanel({ series, totalEvents }: { series: SeriesMeta[]; totalEvents: number }): JSX.Element {
  const reduce = useReducedMotion();
  const sorted = [...series].sort((a, b) => b.total - a.total);
  return (
    <div className="rounded-lg border border-app-border bg-app-card p-4">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-app-muted">Top events</h3>
      <div className="mt-3 space-y-2.5">
        {sorted.map((s) => {
          const pct = totalEvents > 0 ? Math.round((s.total / totalEvents) * 100) : 0;
          return (
            <div key={s.key} data-testid={`top-event-${s.key}`}>
              <div className="mb-1 flex items-center justify-between text-sm">
                <span className="flex items-center gap-1.5 text-app-text"><span className="h-2 w-2 rounded-full" style={{ background: s.color }} />{s.label}</span>
                <span className="text-app-muted">{formatCount(s.total)} · {pct}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-app-muted/15">
                <motion.div initial={reduce ? { width: `${pct}%` } : { width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.6, ease: 'easeOut' }} className="h-full rounded-full" style={{ background: s.color }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AnalyticsSkeleton(): JSX.Element {
  return (
    <div className="mt-4 space-y-4" aria-busy="true" aria-label="Loading analytics" data-testid="analytics-loading">
      <div className="h-9 w-72 animate-pulse rounded-md bg-app-muted/15" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-24 animate-pulse rounded-lg bg-app-muted/15" />)}
      </div>
      <div className="h-80 animate-pulse rounded-lg bg-app-muted/15" />
    </div>
  );
}

function AnalyticsEmpty(): JSX.Element {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-app-border py-12 text-center" data-testid="analytics-empty">
      <Activity className="h-8 w-8 text-app-muted" aria-hidden="true" />
      <p className="text-sm font-medium text-app-text">No events recorded in this range</p>
      <p className="max-w-sm text-sm text-app-muted">Try a wider date range, or check back once the site has sent its first tracked events.</p>
    </div>
  );
}

/** The Analytics area for one installation: KPIs with period-over-period deltas, a toggleable multi-series
 * chart, and a ranked event breakdown. Reselecting the installation remounts this (key={installation.id}). */
export function WebsiteAnalytics({ installation }: { installation: WebsiteInstallation }): JSX.Element {
  const rawGradientId = useId();
  const gradientId = rawGradientId.replace(/[^a-zA-Z0-9]/g, '');
  const [preset, setPreset] = useState<Preset>(30);
  const [customRange, setCustomRange] = useState<{ from: string; to: string } | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [draft, setDraft] = useState({ from: '', to: '' });
  const [draftError, setDraftError] = useState<string | null>(null);
  const [chartType, setChartType] = useState<ChartType>('area');
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());

  const range = customRange ?? rangeForPreset(preset);
  const prevRange = previousRange(range);
  const isCustom = customRange !== null;

  const stats = useQuery({
    queryKey: ['engage', 'website', 'events-stats', installation.id, range.from, range.to],
    queryFn: () => getWebsiteEventsStats(installation.id, range),
  });
  const prevStats = useQuery({
    queryKey: ['engage', 'website', 'events-stats', installation.id, prevRange.from, prevRange.to],
    queryFn: () => getWebsiteEventsStats(installation.id, prevRange),
  });

  function selectPreset(p: Preset): void {
    setPreset(p);
    setCustomRange(null);
    setCustomOpen(false);
  }

  function toggleCustom(): void {
    if (!customOpen) setDraft(customRange ?? range);
    setDraftError(null);
    setCustomOpen((v) => !v);
  }

  function applyCustom(): void {
    if (!draft.from || !draft.to) { setDraftError('Pick both a start and an end date.'); return; }
    if (draft.from > draft.to) { setDraftError('The start date must be before the end date.'); return; }
    if (spanDays(draft.from, draft.to) > MAX_RANGE_DAYS) { setDraftError(`Date range must be ${MAX_RANGE_DAYS} days or fewer.`); return; }
    setCustomRange({ from: draft.from, to: draft.to });
    setCustomOpen(false);
  }

  function toggleSeries(key: string): void {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }

  const built = useMemo(() => (stats.data ? buildSeries(stats.data) : null), [stats.data]);
  const prevBuilt = useMemo(() => (prevStats.data ? buildSeries(prevStats.data) : null), [prevStats.data]);

  const rangeLabel = `${formatDayLabel(range.from)} – ${formatDayLabel(range.to)}`;
  const picker = (
    <RangePicker
      preset={preset} isCustom={isCustom} rangeLabel={rangeLabel} onPreset={selectPreset}
      customOpen={customOpen} onToggleCustom={toggleCustom}
      draft={draft} onDraft={setDraft} onApply={applyCustom} onCancel={() => setCustomOpen(false)} error={draftError}
    />
  );

  if (stats.isPending) {
    return <div data-testid="website-analytics">{picker}<AnalyticsSkeleton /></div>;
  }
  if (stats.isError) {
    return (
      <div data-testid="website-analytics" className="space-y-2">
        {picker}
        <ErrorLine error={stats.error} />
        <Button onClick={() => void stats.refetch()} testId="retry-events-stats">Try again</Button>
      </div>
    );
  }
  if (!built || built.series.length === 0) {
    return <div data-testid="website-analytics" className="space-y-4">{picker}<AnalyticsEmpty /></div>;
  }

  const topEvent = built.ranked[0] ?? null;
  const topEventShare = topEvent && built.totalEvents > 0 ? Math.round((topEvent[1].count / built.totalEvents) * 100) : 0;
  const deltaEvents = prevBuilt ? deltaOf(built.totalEvents, prevBuilt.totalEvents) : undefined;
  const deltaActivity = prevBuilt ? deltaOf(built.totalActivity, prevBuilt.totalActivity) : undefined;
  const deltaDays = prevBuilt ? deltaOf(built.activeDays, prevBuilt.activeDays) : undefined;
  const visibleSeries = built.series.filter((s) => !hidden.has(s.key));

  return (
    <div data-testid="website-analytics" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        {picker}
        <ChartTypeToggle value={chartType} onChange={setChartType} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard index={0} icon={Activity} label="Total events" value={<CountUp value={built.totalEvents} format={formatCount} />} delta={deltaEvents} />
        <KpiCard index={1} icon={Users} label="Visitor activity" value={<CountUp value={built.totalActivity} format={formatCount} />} sub="Summed across event types" delta={deltaActivity} />
        <KpiCard index={2} icon={CalendarRange} label="Active days" value={<span className="inline-flex items-baseline gap-0.5"><CountUp value={built.activeDays} format={(n) => String(n)} />{`/${built.rangeDays}`}</span>} delta={deltaDays} />
        <KpiCard index={3} icon={TrendingUp} label="Top event" value={topEvent ? eventLabel(topEvent[0]) : '—'} sub={topEvent ? `${formatCount(topEvent[1].count)} events · ${topEventShare}% of total` : 'No events yet'} />
      </div>

      <div className="rounded-lg border border-app-border bg-app-card p-4">
        <Legend series={built.series} hidden={hidden} onToggle={toggleSeries} />
        {visibleSeries.length === 0 ? (
          <Empty>All event types are hidden. Pick one above to see it again.</Empty>
        ) : (
          <div className="mt-3 h-80" data-testid="events-chart">
            <ResponsiveContainer width="100%" height="100%">
              {buildChart(chartType, built.data, visibleSeries, gradientId)}
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <TopEventsPanel series={built.series} totalEvents={built.totalEvents} />
    </div>
  );
}
