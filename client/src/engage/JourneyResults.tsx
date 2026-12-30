import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getJourneyResults, type JourneyResults as Results } from './builderApi';
import { Card, ErrorLine, Select } from './ui';

/** Results of a journey (WP-21): treatment versus holdout, with the uplift and its 95% interval. */

const pct = (v: number | null): string => (v === null ? '—' : `${(v * 100).toFixed(1)}%`);
const pts = (v: number | null): string => (v === null ? '—' : `${v >= 0 ? '+' : ''}${(v * 100).toFixed(2)} points`);
const money = (v: number | null): string => (v === null ? '—' : v.toLocaleString(undefined, { maximumFractionDigits: 2 }));

/**
 * The verdict comes from the server's exact test, never from the interval, which is a rough estimate. With small groups the two
 * can disagree either way, so the sentence never uses the interval as the reason.
 */
export function upliftText(r: Results): string {
  const u = r.conversion.uplift;
  if (u.difference === null || u.low === null || u.high === null) return `Not enough data yet: both groups need customers whose ${r.windowHours}-hour window has ended.`;
  const range = `${pts(u.low)} to ${pts(u.high)}`;
  if (!u.significant) return `Not enough data yet to say whether the journey makes a difference. So far the difference is ${pts(u.difference)} (95% interval ${range}), and that can be chance.`;
  const verdict = `${u.difference > 0 ? 'The journey helped' : 'The journey did worse'}: ${pts(u.difference)}`;
  if (u.low <= 0 && u.high >= 0) return `${verdict}. How big the difference really is stays uncertain with so little data: the 95% interval (${range}) is too rough here.`;
  return `${verdict} (95% interval ${range}).`;
}

export function JourneyResults({ journeyId }: { journeyId: string }): JSX.Element {
  const [windowHours, setWindowHours] = useState(72);
  const q = useQuery({ queryKey: ['engage', 'journey-results', journeyId, windowHours], queryFn: () => getJourneyResults(journeyId, windowHours) });
  return (
    <Card title="Results" actions={
      <div className="w-44">
        <Select value={String(windowHours)} onChange={(v) => setWindowHours(Number(v))} ariaLabel="Conversion window"
          options={[{ value: '24', label: 'Within 24 hours' }, { value: '72', label: 'Within 72 hours' }, { value: '168', label: 'Within 7 days' }]} />
      </div>
    }>
      {q.isPending && <p className="text-sm text-app-muted">Loading…</p>}
      <ErrorLine error={q.error} />
      {q.data && !q.data.conversion && <p className="text-sm text-app-muted">Results are not available for this journey.</p>}
      {q.data?.conversion && (
        <div className="space-y-3 text-sm" data-testid="journey-results">
          <p className="text-app-text" data-testid="uplift-text">{upliftText(q.data)}</p>
          <table className="w-full text-left">
            <thead className="text-xs uppercase text-app-muted">
              <tr><th className="py-1">Group</th><th className="py-1">Customers</th><th className="py-1">Converted</th><th className="py-1">Rate</th><th className="py-1">Revenue per customer</th></tr>
            </thead>
            <tbody>
              {(['treatment', 'holdout'] as const).map((g) => {
                const c = q.data!.conversion[g];
                return (
                  <tr key={g} className="border-t border-app-border">
                    <td className="py-1 text-app-text">{g === 'treatment' ? 'Journey' : 'Holdout (no messages)'}</td>
                    <td className="py-1">{c.n}</td>
                    <td className="py-1">{c.converted}</td>
                    <td className="py-1">{pct(c.conversionRate)}</td>
                    <td className="py-1">{money(c.revenuePerCustomer)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="text-xs text-app-muted">
            {q.data.note} Messages: {q.data.messages.created} created, {q.data.messages.heldOut} held out.
            {Object.entries(q.data.messages.byStatus).map(([s, n]) => ` ${s}: ${n}.`).join('')}
          </p>
        </div>
      )}
    </Card>
  );
}

/** A journey for new push subscribers (PX-09): browsers have no orders to compare, so this shows how far each push came. */
export function PushJourneyResults({ journeyId, forCart }: { journeyId: string; forCart: boolean }): JSX.Element {
  const q = useQuery({ queryKey: ['engage', 'journey-results', journeyId, 72], queryFn: () => getJourneyResults(journeyId, 72) });
  const { browsers, pushes } = q.data ?? {};
  return (
    <Card title="Results">
      {q.isPending && <p className="text-sm text-app-muted">Loading…</p>}
      <ErrorLine error={q.error} />
      {browsers && pushes && (
        <div className="space-y-3 text-sm" data-testid="push-journey-results">
          <p className="text-app-text">
            {forCart ? (browsers.entered === 0 ? 'No subscriber has left a cart since this was activated.' : `It started ${browsers.entered.toLocaleString('en')} time${browsers.entered === 1 ? '' : 's'}, once for each cart.`)
              : browsers.entered === 0 ? 'Nobody has subscribed since this was activated.' : `${browsers.entered.toLocaleString('en')} new subscriber${browsers.entered === 1 ? '' : 's'} entered.`}
            {browsers.gone > 0 && ` ${browsers.gone.toLocaleString('en')} had unsubscribed again before a push.`}
          </p>
          {pushes.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="text-xs uppercase text-app-muted">
                  <tr>{['Push', 'Waiting', 'Sent', 'Reached the browser', 'Clicked', 'Not sent'].map((h) => <th key={h} className="py-1 pr-3">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {pushes.map((p) => (
                    <tr key={p.step} className="border-t border-app-border">
                      <td className="py-1 pr-3 font-mono text-xs text-app-text">{p.step}</td>
                      {[p.waiting, p.sent, p.received, p.clicked, p.notSent].map((n, i) => <td key={i} className="py-1">{n.toLocaleString('en')}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
