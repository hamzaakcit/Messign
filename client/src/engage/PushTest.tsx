import { useQuery } from '@tanstack/react-query';
import { listPushCampaigns, type PushCampaign, type PushTestFigures } from './websiteApi';
import { NEW_TEST, testPartOf, type PushForm } from './pushForm';
import { Button, Field, Select, inputClass } from './ui';

/**
 * PX-13 (ADR-051): two texts in one notification. A part of the subscribers gets one or the other by lot, and the rest gets
 * the better one, or both when the figures do not show a better one. The words here never call a text better on their own:
 * the server judges it (server/src/engage/website/pushAbTest.ts).
 */

const count = (n: number): string => n.toLocaleString('en');
const hours = (n: number): string => `${n} hour${n === 1 ? '' : 's'}`;

/** How many times the clicks one text must get before a test this size usually shows it. Null: no size of difference would. */
export function visibleDifference(perText: number, clickRate: number): number | null {
  const needed = clickRate + 2.8 * Math.sqrt((2 * clickRate * (1 - clickRate)) / Math.max(1, perText));
  return perText < 10 || needed >= 1 ? null : needed / clickRate;
}

/** The share that clicked in this website's campaigns, once enough went out to say. */
function usualClickRate(campaigns: PushCampaign[] | undefined): number | null {
  const sent = (campaigns ?? []).reduce((n, c) => n + c.sendCounts.accepted + c.sendCounts.clicked, 0);
  const clicked = (campaigns ?? []).reduce((n, c) => n + c.sendCounts.clicked, 0);
  return sent >= 200 && clicked >= 5 ? clicked / sent : null;
}

/** What a test with this audience can show, said before it is sent. */
export function TestAdvice({ installationId, audience, percent }: { installationId: string; audience: number; percent: number }): JSX.Element | null {
  const past = useQuery({ queryKey: ['engage', 'website', 'push-campaigns', installationId], queryFn: () => listPushCampaigns(installationId) });
  if (audience === 0 || past.isPending) return null;
  const known = usualClickRate(past.data);
  const rate = known ?? 0.05;
  const perText = Math.floor(testPartOf(audience, percent) / 2);
  const times = visibleDifference(perText, rate);
  const basis = `${known ? 'In your notifications so far' : 'If'} about ${Math.max(1, Math.round(rate * 100))} in 100 ${known ? 'clicked' : 'click'}`;
  return (
    <p className="text-xs text-app-text" data-testid="push-test-advice">
      {times === null
        ? `Only about ${count(perText)} would get each text. That is too few to show which one is better, so expect "not enough data".`
        : `About ${count(perText)} get each text. ${basis}. Then one text needs about ${times.toFixed(1)} times the clicks of the other before a test this size can tell them apart.`}
      {percent < 100 && (times === null || times > 1.5) && ' A bigger part, or everyone, shows smaller differences.'}
    </p>
  );
}

/** The second text and how the test runs, inside the composer. */
export function TestFields({ form, change, audience, installationId }: {
  form: PushForm; change: (patch: Partial<PushForm>) => void; audience: number | null; installationId: string;
}): JSX.Element {
  const { test } = form;
  if (!test) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => change({ test: NEW_TEST, visitorTime: false })} testId="push-test-add">Try a second text</Button>
        <p className="text-xs text-app-muted">A part of your subscribers gets one or the other, and the rest gets the better one.</p>
      </div>
    );
  }
  const set = (patch: Partial<typeof test>): void => change({ test: { ...test, ...patch } });
  return (
    <div role="group" aria-labelledby="push-test-heading" className="space-y-3 rounded-md border border-violet-400/60 bg-violet-500/5 p-3" data-testid="push-test-fields">
      <div className="flex items-center justify-between gap-2">
        <p id="push-test-heading" className="text-sm font-medium text-app-text">Text B</p>
        <button type="button" onClick={() => change({ test: null })} className="text-xs font-medium text-app-text underline" data-testid="push-test-remove">Send only one text</button>
      </div>
      <Field label="Title of text B"><input value={test.title} onChange={(e) => set({ title: e.target.value })} maxLength={100} className={inputClass} data-testid="push-test-title-b" /></Field>
      <Field label="Message of text B" hint="Optional"><textarea value={test.body} onChange={(e) => set({ body: e.target.value })} maxLength={300} rows={2} className={`${inputClass} resize-y`} data-testid="push-test-body-b" /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Who is in the test">
          <Select value={String(test.percent)} onChange={(v) => set({ percent: Number(v) })} ariaLabel="Who is in the test" testId="push-test-percent"
            options={[...[20, 30, 50, ...([20, 30, 50, 100].includes(test.percent) ? [] : [test.percent])].sort((a, b) => a - b).map((p) => ({ value: String(p), label: `${p}% first` })), { value: '100', label: 'Everyone' }]} />
        </Field>
        <Field label="Compare the clicks after">
          <Select value={String(test.waitHours)} onChange={(v) => set({ waitHours: Number(v) })} ariaLabel="Compare the clicks after" testId="push-test-wait"
            options={[1, 2, 4, 8, 24, ...([1, 2, 4, 8, 24].includes(test.waitHours) ? [] : [test.waitHours])].sort((a, b) => a - b).map((h) => ({ value: String(h), label: hours(h) }))} />
        </Field>
      </div>
      <p className="text-xs text-app-muted">The picture, page and buttons are the same for both, so a difference comes from the words.</p>
      {audience !== null && <TestAdvice installationId={installationId} audience={audience} percent={test.percent} />}
    </div>
  );
}

/** Who gets what, in the question before sending. */
export function TestPlan({ test, recipients }: { test: NonNullable<PushForm['test']>; recipients: number }): JSX.Element {
  const part = Math.min(recipients, testPartOf(recipients, test.percent));
  const rest = recipients - part;
  return (
    <p className="text-sm text-app-text" data-testid="push-confirm-test">
      {`About ${count(Math.ceil(part / 2))} get text A and ${count(Math.floor(part / 2))} get text B. `}
      {rest > 0 && `The other ${count(rest)} wait. ${hours(test.waitHours)} after the test went out they get the better text, or both, half and half, if the figures do not show a better one.`}
    </p>
  );
}

/** Which text the preview shows. */
export function TextSwitch({ shown, onShow }: { shown: 'a' | 'b'; onShow: (text: 'a' | 'b') => void }): JSX.Element {
  return (
    <div role="group" aria-label="Text in the preview" className="flex gap-1">
      {(['a', 'b'] as const).map((text) => (
        <button key={text} type="button" aria-pressed={shown === text} onClick={() => onShow(text)} data-testid={`push-show-${text}`}
          className={`rounded-md border px-2.5 py-1 text-xs ${shown === text ? 'border-violet-400/60 bg-violet-500/10 text-app-text' : 'border-app-border text-app-muted'}`}>
          Text {text.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

const clickedOf = (f: PushTestFigures): string => `${count(f.clicked)} of ${count(f.sent)}`;
const share = (f: PushTestFigures): string => (f.sent > 0 ? `${((f.clicked / f.sent) * 100).toFixed(1)}%` : '—');
const time = (iso: string): string => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

/** Where the test of a sent campaign stands, and what it showed. */
export function TestOutcome({ campaign }: { campaign: PushCampaign }): JSX.Element | null {
  const { test, status } = campaign;
  if (!test) return null;
  const { result, rest, decidedAt } = test;
  const restSent = rest.a.sent + rest.b.sent;
  // Cancelled, or a day late because sending was off: then the rest gets nothing.
  const hasRest = test.percent < 100 && status !== 'canceled' && campaign.expiredSends === 0;
  const state = ((): string => {
    if (result?.winner) {
      const [won, lost] = result.winner === 'a' ? [result.a, result.b] : [result.b, result.a];
      return `Text ${result.winner.toUpperCase()} was clearly better: ${clickedOf(won)} clicked, against ${clickedOf(lost)}.${hasRest ? ' The rest gets it.' : ''}`;
    }
    if (result) {
      return `Not enough data to name a better text: ${clickedOf(result.a)} clicked text A and ${clickedOf(result.b)} text B, which can be chance.${hasRest ? ' The rest gets both, half and half.' : ''}`;
    }
    if (status === 'canceled') return 'Cancelled before the clicks were compared.';
    if (status === 'paused') return 'Paused. The clicks are compared after you resume.';
    if (test.decidesAt) return `The clicks are compared ${Date.parse(test.decidesAt) > Date.now() ? `on ${time(test.decidesAt)}` : 'in a moment'}. Until then neither text counts as better.`;
    return `The clicks are compared ${hours(test.waitHours)} after the last notification of the test went out.`;
  })();
  return (
    <div className="mt-4 space-y-2" data-testid="push-test-outcome">
      <p className="text-xs font-medium uppercase tracking-wide text-app-muted">Text A against text B</p>
      <table className="w-full text-xs">
        <thead><tr className="text-left text-app-muted"><th className="py-1 pr-2 font-medium">Text</th><th className="py-1 pr-2 font-medium">Sent</th><th className="py-1 pr-2 font-medium">Clicked</th><th className="py-1 font-medium">Share</th></tr></thead>
        <tbody>
          {([['A', campaign.title, test.a], ['B', test.title, test.b]] as const).map(([name, title, f]) => (
            <tr key={name} className="border-t border-app-border align-top text-app-text" data-testid={`push-test-row-${name.toLowerCase()}`}>
              <td className="break-words py-1 pr-2"><span className="font-medium">{name}</span> {title}</td><td className="py-1 pr-2">{count(f.sent)}</td><td className="py-1 pr-2">{count(f.clicked)}</td><td className="py-1">{share(f)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm text-app-text" data-testid="push-test-state">{state}</p>
      {test.laterWinner && <p className="text-sm text-app-text" data-testid="push-test-later">With everything sent by now, text {test.laterWinner.toUpperCase()} is clearly better.</p>}
      {restSent > 0 && (
        <p className="text-xs text-app-muted" data-testid="push-test-rest">
          The rest: {[['A', rest.a] as const, ['B', rest.b] as const].filter(([, f]) => f.sent > 0).map(([name, f]) => `${clickedOf(f)} clicked text ${name}`).join(', ')}.
        </p>
      )}
      {decidedAt && <p className="text-xs text-app-muted">Compared on {time(decidedAt)}. Clicks after that are in the table, but no longer change the result.</p>}
    </div>
  );
}
