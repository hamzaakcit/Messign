import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { cartReminderKey, getCartReminder, saveCartReminder, stopCartReminder, trackCode, type CartReminder, type WebsiteInstallation } from './websiteApi';
import { ReadyPushCard } from './ReadyPushCard';
import { Button, ErrorLine, Field, formatTime, inputClass } from './ui';

/** PX-10 (ADR-059): one push for a subscriber who left something in the cart, unless they order first. */

const SUGGESTED = {
  Turkish: { title: 'Sepetiniz sizi bekliyor', body: 'Kaldığınız yerden devam edebilirsiniz.' },
  English: { title: 'Your cart is waiting', body: 'You can go on where you left off.' },
};
const WAITS = [{ minutes: 30, label: '30 minutes' }, { minutes: 60, label: '1 hour' }, { minutes: 180, label: '3 hours' }, { minutes: 1440, label: '1 day' }];
const waitText = (minutes: number | null): string => WAITS.find((w) => w.minutes === minutes)?.label ?? `${minutes ?? 60} minutes`;
const WEEK = 7 * 86_400_000;

export function PushCart({ installation, start }: { installation: WebsiteInstallation; start?: boolean }): JSX.Element | null {
  const q = useQuery({ queryKey: cartReminderKey(installation.id), queryFn: () => getCartReminder(installation.id) });
  if (q.isError) return <ErrorLine error={q.error} />;
  if (!q.data) return null;
  return <Reminder start={start} installation={installation} data={q.data} again={() => void q.refetch()} looking={q.isFetching} />;
}

function Reminder({ start, installation, data, again, looking }: { start?: boolean; installation: WebsiteInstallation; data: CartReminder; again: () => void; looking: boolean }): JSX.Element {
  const { on, content, simple, reports, closedFirst } = data;
  const [chosen, setChosen] = useState<number | null>(null);
  const afterMinutes = chosen ?? data.afterMinutes ?? 60;
  const ready = reports.cart !== null && reports.order !== null;
  // A shop that changes its order page can lose the report without noticing, and then buyers are reminded.
  const quiet = on && (reports.order === null || Date.now() - new Date(reports.order).getTime() > WEEK);
  return (
    <ReadyPushCard start={start} installation={installation} id="push-cart" title="Cart reminder" data={data} queryKey={cartReminderKey(installation.id)} suggested={SUGGESTED}
      summary={on && content ? <>A subscriber who leaves something in the cart gets &ldquo;{content.title}&rdquo; {waitText(data.afterMinutes)} after their last visit{simple ? '' : ', and what else its journey says'}. An order cancels it.</>
        : 'One push for a subscriber who left something in the cart. An order cancels it.'}
      figures={closedFirst > 0 ? `${closedFirst.toLocaleString('en')} ordered or emptied the cart first` : undefined}
      stopTitle="Turn off the cart reminder?" stopText="Nobody is reminded any more, and what still waits is not sent. The text is kept."
      formNote="It goes to subscribers who accepted analytics and marketing. In your quiet hours it waits until they end, and it counts for the weekly limit."
      blocked={ready || on ? undefined : <Reports reports={reports} again={again} looking={looking} />}
      extra={(
        <Field label="Wait after the last visit">
          <select value={afterMinutes} onChange={(e) => setChosen(Number(e.target.value))} className={inputClass} data-testid="push-cart-wait">
            {[...WAITS, ...(WAITS.some((w) => w.minutes === afterMinutes) ? [] : [{ minutes: afterMinutes, label: waitText(afterMinutes) }])].map((w) => <option key={w.minutes} value={w.minutes}>{w.label}</option>)}
          </select>
        </Field>
      )}
      save={(text) => saveCartReminder(installation.id, { ...text, afterMinutes })} stop={() => stopCartReminder(installation.id)}>
      {quiet && (
        <p role="status" className="rounded-md border border-amber-500/40 bg-amber-500/5 p-2 text-xs text-app-text" data-testid="push-cart-quiet">
          <span className="font-medium">Check your order page.</span> {reports.order ? `The last order was reported ${formatTime(reports.order)}.` : 'No order was reported in the last 30 days.'} If you did sell something since, buyers are being reminded of what they already bought.
        </p>
      )}
    </ReadyPushCard>
  );
}

/** What the website has to say before anybody can be reminded. */
function Reports({ reports, again, looking }: { reports: CartReminder['reports']; again: () => void; looking: boolean }): JSX.Element {
  const rows = [
    { key: 'cart', when: 'Something is put in the cart', code: trackCode('cart_add'), at: reports.cart },
    { key: 'order', when: 'An order is complete', code: trackCode('order_completed'), at: reports.order },
  ];
  return (
    <div className="space-y-2 rounded-md border border-app-border p-3 text-sm" data-testid="push-cart-reports">
      <p className="text-app-text">First your website has to report two things. Without the second, people would be reminded of what they already bought.</p>
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.key} data-testid={`push-cart-report-${r.key}`}>
            <span className="text-app-text">{r.when}: </span>
            <span className={r.at ? 'text-emerald-700' : 'text-amber-700'}>{r.at ? `reported ${formatTime(r.at)}` : 'not reported yet'}</span>
            {!r.at && <code className="mt-1 block overflow-x-auto rounded bg-app-muted/10 p-2 font-mono text-xs text-app-text">{r.code}</code>}
          </li>
        ))}
      </ul>
      <p className="text-xs text-app-muted">
        If your shop has a button that empties the cart, report that too: <code className="font-mono">{trackCode('cart_cleared')}</code>. Reports count only from visitors who accepted analytics, so accept the consent bar when you try it.
      </p>
      <Button onClick={again} disabled={looking} testId="push-cart-again">{looking ? 'Checking…' : 'Check again'}</Button>
    </div>
  );
}
