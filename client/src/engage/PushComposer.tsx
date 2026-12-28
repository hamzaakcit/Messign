import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Send, Sparkles, X } from 'lucide-react';
import {
  deletePushDraft, estimatePushAudience, getBrandLook, getPushLimits, listPushTestSendCandidates, pushLimitsKey, savePushDraft, sendPushDraft, sendTestPushNotification,
  type AudienceRule, type PushEstimate, type PushText, type SendTestPushInput, type WebsiteInstallation,
} from './websiteApi';
import { AudienceBuilder, audienceRuleFrom, conditionIssue } from './audienceBuilder';
import { brandLookKey } from './WebsiteLook';
import { ImagePropertyField } from './popupEditor/propertyControls';
import { EMPTY_FORM, MAX_BUTTONS, myTimeZone, pageAddress, pushContent, pushFormProblem, pushInput, pushTarget, type PushForm } from './pushForm';
import { PushAiTexts } from './PushAiTexts';
import { PushPreview } from './PushPreview';
import { TestFields, TestPlan, TextSwitch } from './PushTest';
import { TestFollowUp } from './pushVisibility';
import { Button, ErrorLine, Field, inputClass } from './ui';

/**
 * PX-06 (ADR-045): writes one push notification. The text can come from the AI, pictures come from the library, and pages
 * are written as the visitor sees them. Work is kept as a draft, and sending always asks first, with the number of
 * subscribers it goes to. Everything is saved as a draft before it is sent, so a refusal never costs the text.
 */

const FRIENDLY_ERROR: Record<string, string> = {
  policy_unpublished: 'Publish a consent policy for this installation before sending a campaign.',
  category_not_published: 'The published consent policy does not include website_marketing. Add it in Consent policies first.',
  cross_origin_destination: 'Every page must be on your own website.',
  not_active: 'This installation is not active.',
  not_draft: 'This draft was already sent or deleted, perhaps in another window. Close this and look at the list.',
  not_found: 'This draft was deleted. Close this and look at the list.',
  verification_required: 'This installation needs current domain verification.',
  send_mode_off: 'Sending is switched off on this server, so no push notification can go out.',
  send_mode_sandbox: 'This server is in sandbox mode, so push campaigns cannot be sent to visitors. You can still send a test.',
  tenant_send_disabled: 'Sending is off for your organization. Turn it on in Settings first.',
  test_same_text: 'Text A and text B are the same. Change one of them.',
  test_visitor_time: 'With two texts everyone gets it at the same moment, not at an hour on their own clock.',
  website_test_mode: 'This website is in test mode, so push campaigns cannot be sent to visitors. Go live in Setup first. You can still send a test.',
};

function PushError({ error }: { error: unknown }): JSX.Element | null {
  const friendly = FRIENDLY_ERROR[(error as { body?: { code?: string } } | null)?.body?.code ?? ''];
  return friendly ? <p role="alert" className="text-sm text-red-600">{friendly}</p> : <ErrorLine error={error} />;
}

/** What went out, for the line above the list. */
export interface SentPush {
  /** Without those the weekly limit leaves out. */
  recipients: number;
  /** Of these, who gets it after quiet hours. */
  quiet: number;
  at: string | null;
  visitorTime: boolean;
  /** Two texts, and some wait for the result. */
  testFirst: boolean;
}

export const people = (n: number): string => `${n.toLocaleString('en')} subscriber${n === 1 ? '' : 's'}`;

/** How many subscribers the chosen audience has now. Waits until the typing stops. */
function useAudience(installationId: string, form: PushForm): { invalid: boolean; isPending: boolean; isError: boolean; size: number | null } {
  const invalid = !form.allEligible && form.conditions.some((c) => conditionIssue(c) !== null);
  const key = JSON.stringify(audienceRuleFrom(form.allEligible, form.combinator, form.conditions) ?? { all: true });
  const [settled, setSettled] = useState(key);
  useEffect(() => {
    const t = setTimeout(() => setSettled(key), 400);
    return () => clearTimeout(t);
  }, [key]);
  const q = useQuery({
    queryKey: ['engage', 'website', 'push-audience-estimate', installationId, settled],
    queryFn: () => estimatePushAudience(installationId, { audienceRule: JSON.parse(settled) as AudienceRule }),
    enabled: !invalid,
    staleTime: 10_000,
  });
  return { invalid, isPending: q.isPending, isError: q.isError, size: invalid ? null : q.data?.estimate ?? null };
}

function AudienceEstimate({ audience }: { audience: ReturnType<typeof useAudience> }): JSX.Element {
  if (audience.invalid) return <p className="text-xs text-app-muted">Fix the condition above to see an estimate.</p>;
  return (
    <p className="text-xs text-app-muted" data-testid="push-audience-estimate" aria-live="polite">
      {audience.isPending ? 'Counting…' : audience.size === null ? 'Could not count the audience.' : `${people(audience.size)} right now`}
    </p>
  );
}

/** Sends what the form holds to one chosen browser, past the audience and the queue. Never part of a campaign's figures. */
function TestSendPanel({ installation, content, text }: {
  installation: WebsiteInstallation; content: Omit<SendTestPushInput, 'subscriptionId'> | null;
  /** Which of two texts it sends: the one in the preview. */
  text: 'a' | 'b' | null;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const [subscriptionId, setSubscriptionId] = useState('');
  const candidates = useQuery({
    queryKey: ['engage', 'website', 'push-test-candidates', installation.id],
    queryFn: () => listPushTestSendCandidates(installation.id),
    enabled: open,
  });
  const send = useMutation({ mutationFn: () => sendTestPushNotification(installation.id, { ...content!, subscriptionId }) });

  if (!open) return <Button onClick={() => setOpen(true)} testId="push-test-open">Send test</Button>;
  return (
    <div role="group" aria-labelledby="push-test-title" className="w-full space-y-2 rounded-md border border-app-border bg-app-card p-3">
      <p id="push-test-title" className="text-sm font-medium text-app-text">Send a test notification{text && `: text ${text.toUpperCase()}`}</p>
      {text && <p className="text-xs text-app-muted">The preview above decides which text goes out.</p>}
      {candidates.isPending && <p className="text-sm text-app-muted">Loading your subscribed browsers…</p>}
      {candidates.isError && <ErrorLine error={candidates.error} />}
      {candidates.data && candidates.data.length === 0 && (
        <p className="text-sm text-app-muted">No active subscriptions yet on this installation. Subscribe your own browser on the live site first.</p>
      )}
      {candidates.data && candidates.data.length > 0 && (
        <Field label="Send to">
          <select value={subscriptionId} onChange={(e) => setSubscriptionId(e.target.value)} className={inputClass} data-testid="push-test-subscription">
            <option value="">Choose a subscription…</option>
            {candidates.data.map((c) => (
              <option key={c.id} value={c.id}>{c.browserHint ?? 'Unknown browser'} · subscribed {new Date(c.createdAt).toLocaleDateString()}</option>
            ))}
          </select>
        </Field>
      )}
      {!content && <p className="text-xs text-app-muted">Write a title, and correct the pages, before you test it.</p>}
      <PushError error={send.error} />
      {send.data && send.data.status === 'failed' && (
        <p role="status" className="text-sm text-red-600" data-testid="push-test-result">Not delivered ({send.data.code ?? 'error'}).</p>
      )}
      {send.data && send.data.status === 'accepted' && (
        <TestFollowUp key={send.submittedAt} installation={installation} testId={send.data.testId} />
      )}
      <div className="flex flex-wrap gap-2">
        <Button kind="primary" onClick={() => send.mutate()} disabled={!subscriptionId || !content || send.isPending} testId="push-test-send">
          {send.isPending ? 'Sending…' : 'Send test'}
        </Button>
        <Button onClick={() => setOpen(false)} disabled={send.isPending}>Close</Button>
      </div>
    </div>
  );
}

/** The last step. The number is asked for again here, because the one in the form can be minutes old. */
function ConfirmSend({ installation, form, onSend, onBack, sending }: {
  installation: WebsiteInstallation; form: PushForm; onSend: (expected: PushEstimate) => void; onBack: () => void; sending: boolean;
}): JSX.Element {
  const [askedAt] = useState(() => Date.now());
  const count = useQuery({
    queryKey: ['engage', 'website', 'push-send-count', installation.id, askedAt],
    queryFn: () => estimatePushAudience(installation.id, pushTarget(form)),
    gcTime: 0,
  });
  const limits = useQuery({ queryKey: pushLimitsKey(installation.id), queryFn: () => getPushLimits(installation.id) });
  const { estimate = 0, atLimit = 0, quiet = 0 } = count.data ?? {};
  const get = estimate - atLimit;
  const week = limits.data?.weeklyMax ? `${limits.data.weeklyMax} notification${limits.data.weeklyMax === 1 ? '' : 's'}` : 'enough notifications';
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  const when = form.later ? new Date(form.at).toLocaleString([], { dateStyle: 'full', timeStyle: 'short' }) : null;
  return (
    <div ref={box} tabIndex={-1} role="group" aria-labelledby="push-confirm-title" className="mt-4 space-y-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-3 outline-none" data-testid="push-confirm">
      <p id="push-confirm-title" className="text-sm font-medium text-app-text" aria-live="polite">
        {count.isPending ? 'Counting your subscribers…'
          : count.isError ? 'Could not count who would get it.'
          : get === 0 ? 'Nobody would get this now.'
          : when ? `Send to ${people(get)} on ${when}${form.visitorTime ? ', on their own clock' : ''}?` : `Send to ${people(get)} now?`}
      </p>
      {count.isError && <PushError error={count.error} />}
      {get > 0 && form.test && <TestPlan test={form.test} recipients={get} />}
      {count.data && estimate > 0 && atLimit > 0 && (
        <p className="text-sm text-app-text" data-testid="push-confirm-limit">
          {get === 0 ? `Everyone who fits already got ${week} within a week. You can keep it as a draft and send it later.`
            : `${people(atLimit)} more would fit, but already got ${week} within a week, so they are left out.`}
        </p>
      )}
      {quiet > 0 && (
        <p className="text-sm text-app-text" data-testid="push-confirm-quiet">
          {quiet === get ? (get === 1 ? 'It is quiet time for this subscriber' : 'It is quiet time for all of them') : `It is quiet time for ${quiet.toLocaleString('en')} of them`}
          {when ? ' then' : ' now'}{limits.data?.quietHours ? `. They get it at ${limits.data.quietHours.end}, on their own clock.` : '. They get it when their quiet hours end.'}
        </p>
      )}
      {count.data && estimate === 0 && <p className="text-sm text-app-text">{form.allEligible ? 'This website has no subscribers yet.' : 'No subscriber fits the audience you chose.'} You can keep it as a draft.</p>}
      {get > 0 && (
        <p className="text-sm text-app-text">
          {when ? 'You can still cancel it until then. Someone who subscribes after this moment does not get it.' : 'A notification that went out cannot be taken back.'} One person with two browsers counts twice.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {count.isError ? <Button onClick={() => void count.refetch()}>Count again</Button>
          : (count.isPending || get > 0) && (
            <Button kind="primary" onClick={() => onSend(count.data!)} disabled={!count.data || sending} testId="push-confirm-send">
              {sending ? 'Sending…' : when ? 'Yes, schedule it' : 'Yes, send it'}
            </Button>
          )}
        <Button onClick={onBack} disabled={sending} testId="push-confirm-back">Not yet</Button>
      </div>
    </div>
  );
}

export function PageField({ label, value, onChange, origin, empty, testId }: {
  label: string; value: string; onChange: (v: string) => void; origin: string; empty: string; testId: string;
}): JSX.Element {
  const address = pageAddress(value, origin);
  return (
    <div>
      <Field label={label}>
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder="/sale" inputMode="url" autoCapitalize="none" spellCheck={false} className={inputClass} data-testid={testId} />
      </Field>
      <p className={`mt-1 break-all text-xs ${address ? 'text-app-muted' : 'text-red-600'}`} {...(address ? {} : { role: 'alert' })} data-testid={`${testId}-opens`}>
        {address === null ? `This must be a page on ${origin}.` : value.trim() ? `Opens ${address}` : empty}
      </p>
    </div>
  );
}

export const TextLink = ({ onClick, children, testId }: { onClick: () => void; children: string; testId?: string }): JSX.Element => (
  <button type="button" onClick={onClick} data-testid={testId} className="text-xs font-medium text-app-text underline">{children}</button>
);

export function PushComposer({ installation, start, draftId: openedDraft, onClose, onSent, onDirtyChange }: {
  installation: WebsiteInstallation;
  /** The form of an opened draft; none for a new notification. */
  start?: PushForm;
  draftId?: string;
  onClose: () => void;
  onSent: (sent: SentPush) => void;
  onDirtyChange?: (dirty: boolean) => void;
}): JSX.Element {
  const { id, origin } = installation;
  const qc = useQueryClient();
  const [form, setForm] = useState<PushForm>(start ?? EMPTY_FORM);
  const [saved, setSaved] = useState(form);
  const [draftId, setDraftId] = useState(openedDraft ?? null);
  const [asking, setAsking] = useState<'send' | 'leave' | 'delete' | null>(null);
  const [writing, setWriting] = useState(false);
  const [shown, setShown] = useState<'a' | 'b'>('a');
  const audience = useAudience(id, form);
  const [problem, setProblem] = useState<string | null>(null);
  const brand = useQuery({ queryKey: brandLookKey(id), queryFn: () => getBrandLook(id) });
  const ownIcon = brand.data?.iconUrl ?? '';
  const icon = form.icon ?? ownIcon;
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);
  useEffect(() => {
    if (!dirty) return undefined;
    const onLeave = (event: BeforeUnloadEvent): void => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [dirty]);

  const refreshList = (): Promise<void> => qc.invalidateQueries({ queryKey: ['engage', 'website', 'push-campaigns'] });
  async function keep(): Promise<string> {
    const draft = await savePushDraft(id, pushInput(form, origin, ownIcon), draftId);
    setDraftId(draft.id);
    setSaved(form);
    return draft.id;
  }
  const save = useMutation({ mutationFn: keep, onSuccess: refreshList });
  const send = useMutation({
    mutationFn: async (_expected: PushEstimate) => sendPushDraft(id, await keep()),
    onSuccess: ({ campaign, recipientsQueued }, { atLimit = 0, quiet = 0 }) => {
      void refreshList();
      onSent({ recipients: Math.max(0, recipientsQueued - atLimit), quiet, at: form.later ? new Date(form.at).toISOString() : null, visitorTime: campaign.visitorTime, testFirst: !!form.test && form.test.percent < 100 });
    },
    // The draft was kept before the server refused to send it.
    onError: () => { setAsking(null); void refreshList(); },
  });
  const remove = useMutation({ mutationFn: () => deletePushDraft(id, draftId!), onSuccess: async () => { await refreshList(); onClose(); } });
  const busy = save.isPending || send.isPending || remove.isPending;

  /** Any change takes back the question that was open: it was about the text as it stood. */
  function change(patch: Partial<PushForm>): void {
    setForm((f) => ({ ...f, ...patch }));
    setProblem(null);
    setAsking(null);
    save.reset();
    send.reset();
  }
  function check(sending: boolean): boolean {
    const found = pushFormProblem(form, origin, sending);
    setProblem(found);
    return found === null;
  }
  const changeButton = (i: number, patch: Partial<PushForm['buttons'][number]>): void => (
    change({ buttons: form.buttons.map((b, j) => (j === i ? { ...b, ...patch } : b)) }));
  function useText(text: PushText, as: 'a' | 'b'): void {
    setShown(as);
    if (as === 'b') { if (form.test) change({ test: { ...form.test, title: text.title, body: text.body } }); return; }
    change({
      title: text.title, body: text.body, name: form.name || text.name,
      buttons: text.buttons.map((label, i) => ({ label, page: form.buttons[i]?.page ?? '' })),
    });
    if (!form.test) setWriting(false); // two texts: the second one is chosen from the same list
  }
  // What the preview and "Send test" are about.
  const seen: PushForm = form.test && shown === 'b' ? { ...form, title: form.test.title, body: form.test.body } : form;

  return (
    <div className="rounded-lg border border-app-border bg-app-card p-4" data-testid="push-new-campaign">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-app-text">{draftId ? 'Draft notification' : 'New notification'}</h3>
        {!writing && (
          <Button onClick={() => setWriting(true)} testId="push-ai-open">
            <span className="flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Write with AI</span>
          </Button>
        )}
      </div>
      {writing && <div className="mb-4"><PushAiTexts installation={installation} two={form.test !== null} onChoose={useText} onClose={() => setWriting(false)} /></div>}

      <fieldset disabled={busy} className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-4">
          <Field label={form.test ? 'Title of text A' : 'Title'} hint="Up to about 40 characters fit everywhere"><input value={form.title} onChange={(e) => change({ title: e.target.value })} maxLength={100} className={inputClass} data-testid="push-title" /></Field>
          <Field label={form.test ? 'Message of text A' : 'Message'} hint="Optional. One short sentence reads best"><textarea value={form.body} onChange={(e) => change({ body: e.target.value })} maxLength={300} rows={2} className={`${inputClass} resize-y`} data-testid="push-body" /></Field>
          <TestFields form={form} change={change} audience={audience.size} installationId={id} />
          <PageField label="Page it opens" value={form.page} onChange={(page) => change({ page })} origin={origin} empty="Opens your home page." testId="push-page" />

          <div className="space-y-2">
            <p className="text-sm font-medium text-app-text">Buttons <span className="font-normal text-app-muted">(optional, up to {MAX_BUTTONS})</span></p>
            {form.buttons.map((b, i) => (
              <div key={i} className="flex items-start gap-2 rounded-md border border-app-border p-2.5" data-testid={`push-button-${i}`}>
                <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                  <Field label="What it says"><input value={b.label} onChange={(e) => changeButton(i, { label: e.target.value })} maxLength={25} className={inputClass} data-testid={`push-button-label-${i}`} /></Field>
                  <PageField label="Page it opens" value={b.page} onChange={(page) => changeButton(i, { page })} origin={origin} empty="Opens the same page as the notification." testId={`push-button-page-${i}`} />
                </div>
                <button type="button" onClick={() => change({ buttons: form.buttons.filter((_, j) => j !== i) })} aria-label={`Remove button ${i + 1}`} className="rounded p-1 text-app-muted hover:bg-app-muted/10 hover:text-app-text">
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
            {form.buttons.length < MAX_BUTTONS && (
              <Button onClick={() => change({ buttons: [...form.buttons, { label: '', page: '' }] })} testId="push-add-button">
                <span className="flex items-center gap-1"><Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add a button</span>
              </Button>
            )}
            {form.buttons.some((b) => b.page.trim()) && (
              <p className="text-xs text-app-muted" data-testid="push-button-file">
                A button opens its own page only when your website has the current notification file. An older file opens the page of the notification.{' '}
                <a href="/sdk/v1/push-sw.js" download="messign-push-sw.js" className="font-medium text-app-text underline">Download the file</a>
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <ImagePropertyField label="Icon (small, square)" value={icon} installationId={id} onCommit={(v) => change({ icon: v })} testId="push-icon" valueText={icon && icon === ownIcon ? "Website icon" : 'Your picture'} />
              <div className="flex gap-3">
                {ownIcon && icon !== ownIcon && <TextLink onClick={() => change({ icon: null })} testId="push-icon-own">Use my website&apos;s icon</TextLink>}
                {icon && <TextLink onClick={() => change({ icon: '' })} testId="push-icon-none">No icon</TextLink>}
              </div>
            </div>
            <div className="space-y-1.5">
              <ImagePropertyField label="Picture (optional, twice as wide as high)" value={form.image} installationId={id} onCommit={(v) => change({ image: v })} testId="push-image" valueText="Your picture" />
              {form.image && <TextLink onClick={() => change({ image: '' })} testId="push-image-none">Remove picture</TextLink>}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-app-text">Who gets it</p>
            <AudienceBuilder
              allEligible={form.allEligible} setAllEligible={(allEligible) => change({ allEligible })}
              combinator={form.combinator} setCombinator={(combinator) => change({ combinator })}
              conditions={form.conditions} setConditions={(conditions) => change({ conditions })} everyone="All subscribers"
            />
            <AudienceEstimate audience={audience} />
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-app-text">When</p>
            <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="When it goes out">
              {([[false, 'Right away'], [true, 'At a set time']] as const).map(([later, label]) => (
                <button key={label} type="button" role="radio" aria-checked={form.later === later} onClick={() => change({ later })} data-testid={later ? 'push-later' : 'push-now'}
                  className={`rounded-md border px-3 py-1.5 text-sm ${form.later === later ? 'border-violet-400/60 bg-violet-500/10 text-app-text' : 'border-app-border text-app-muted'}`}>
                  {label}
                </button>
              ))}
              {form.later && <input type="datetime-local" value={form.at} onChange={(e) => change({ at: e.target.value })} aria-label="Date and time" className={`${inputClass} !w-auto`} data-testid="push-scheduled-at" />}
            </div>
            {form.later && (
              <>
                <p className="text-xs text-app-muted" data-testid="push-clock">{form.visitorTime ? 'Someone whose clock is already past that hour gets it at once.' : `On your clock (${myTimeZone()}).`}</p>
                {form.test ? <p className="text-xs text-app-muted">With two texts everyone in the test gets it at the same moment, so that the clicks can be compared.</p> : (
                  <label className="flex items-center gap-2 text-sm text-app-text">
                    <input type="checkbox" checked={form.visitorTime} onChange={(e) => change({ visitorTime: e.target.checked })} data-testid="push-visitor-time" />
                    At this hour on each visitor&apos;s own clock
                  </label>
                )}
              </>
            )}
          </div>

          <Field label="Name in your list" hint="Optional. Visitors do not see it"><input value={form.name} onChange={(e) => change({ name: e.target.value })} maxLength={200} placeholder={form.title} className={inputClass} data-testid="push-name" /></Field>
        </div>
        <div className="min-w-0 space-y-2 lg:sticky lg:top-4 lg:self-start">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-app-text">Preview</p>
            {form.test && <TextSwitch shown={shown} onShow={setShown} />}
          </div>
          <PushPreview look={{ title: seen.title, body: seen.body, iconUrl: icon, imageUrl: form.image, buttons: form.buttons.map((b) => b.label.trim()) }} site={new URL(origin).host} />
        </div>
      </fieldset>

      <div className="mt-4 space-y-2">
        {problem && <p role="alert" className="text-sm text-red-600" data-testid="push-problem">{problem}</p>}
        <PushError error={save.error ?? send.error ?? remove.error} />
        {send.isError && draftId && !dirty && <p className="text-sm text-app-text">It was not sent. Your text is kept as a draft.</p>}
        {save.isSuccess && !dirty && <p role="status" className="text-sm text-emerald-700" data-testid="push-saved">Draft saved. Nobody gets it until you send it.</p>}
      </div>

      {asking === 'send' && <ConfirmSend installation={installation} form={form} onSend={(expected) => send.mutate(expected)} onBack={() => setAsking(null)} sending={send.isPending} />}
      {asking === 'leave' && (
        <div role="group" aria-labelledby="push-leave-title" className="mt-4 space-y-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-3" data-testid="push-leave">
          <p id="push-leave-title" className="text-sm font-medium text-app-text">Close without saving your changes?</p>
          <div className="flex flex-wrap gap-2">
            <Button kind="danger" onClick={onClose} testId="push-leave-confirm">Close without saving</Button>
            <Button onClick={() => setAsking(null)}>Keep writing</Button>
          </div>
        </div>
      )}
      {asking === 'delete' && (
        <div role="group" aria-labelledby="push-delete-title" className="mt-4 space-y-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-3" data-testid="push-delete-ask">
          <p id="push-delete-title" className="text-sm font-medium text-app-text">Delete this draft? This cannot be undone.</p>
          <div className="flex flex-wrap gap-2">
            <Button kind="danger" onClick={() => remove.mutate()} disabled={busy} testId="push-delete-confirm">{remove.isPending ? 'Deleting…' : 'Yes, delete it'}</Button>
            <Button onClick={() => setAsking(null)} disabled={busy}>Keep it</Button>
          </div>
        </div>
      )}

      {asking === null && (
        <div className="mt-4 flex flex-wrap items-start gap-2">
          <Button kind="primary" onClick={() => { if (check(true)) { send.reset(); setAsking('send'); } }} disabled={busy} testId="push-submit">
            <span className="flex items-center gap-1.5"><Send className="h-3.5 w-3.5" aria-hidden="true" /> {form.later ? 'Schedule…' : 'Send…'}</span>
          </Button>
          <Button onClick={() => { if (check(false)) save.mutate(); }} disabled={busy || (!dirty && draftId !== null)} testId="push-save-draft">{save.isPending ? 'Saving…' : 'Save draft'}</Button>
          <Button onClick={() => (dirty ? setAsking('leave') : onClose())} disabled={busy} testId="push-close">Close</Button>
          {draftId && <Button kind="danger" onClick={() => setAsking('delete')} disabled={busy} testId="push-delete">Delete draft</Button>}
        </div>
      )}
      <div className="mt-3 flex border-t border-app-border pt-3">
        <TestSendPanel installation={installation} text={form.test ? shown : null} content={pushFormProblem(form, origin, false) === null ? pushContent(seen, origin, ownIcon) : null} />
      </div>
    </div>
  );
}
