import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ApiIssues, addJourneyVersion, createJourney, listSegments, listTemplates, validateJourney, type Issue,
} from './builderApi';
import {
  OPS, STEP_TYPES, definitionToForm, emptyForm, emptyLeaf, formToDefinition, newStep, stepFits, runsForBrowsers, whatsappOrEmailSteps,
  type JourneyForm, type LeafForm, type Op, type StepForm, type StepType,
} from './journeyForm';
import { PageField, TextLink } from './PushComposer';
import { PushPreview } from './PushPreview';
import { ImagePropertyField } from './popupEditor/propertyControls';
import { codeListEnd, codeListsKey, listCodeLists, type CodeList } from './codeListsApi';
import { listPopupCampaigns, listWebsiteInstallations, type WebsiteInstallation } from './websiteApi';
import { Button, Card, Field, Issues, Select, TextInput, inputClass } from './ui';

/**
 * Form-based journey editor (WP-20). Edits a journey definition through a form, or as JSON for what the form does not
 * cover; the server validates on demand and on save. Saving creates the journey (version 1) or a new version; either
 * way it is a draft that a tenant admin approves and activates on the journey page.
 */

const STEP_LABEL: Record<StepType, string> = { delay: 'Wait', wait_until: 'Wait for an event', branch: 'Branch', message: 'Send a message', push: 'Send a push', code: 'Give a discount code', wait_code_end: 'Wait until before the code ends', exit: 'End' };
const CHANNEL_LABEL = { email: 'Email', whatsapp: 'WhatsApp' } as const;
interface TemplateOption { key: string; channel: 'email' | 'whatsapp' }
const OP_LABEL: Record<Op, string> = {
  eq: 'is', neq: 'is not', gt: '>', gte: '≥', lt: '<', lte: '≤', contains: 'contains', in: 'is one of', exists: 'is set', not_exists: 'is not set',
};

function LeafEditor({ leaf, onChange, scopes, label }: { leaf: LeafForm; onChange: (l: LeafForm) => void; scopes: string; label: string }): JSX.Element {
  return (
    <div className="grid gap-2 sm:grid-cols-[2fr_1fr_2fr]" aria-label={label}>
      <TextInput value={leaf.field} onChange={(field) => onChange({ ...leaf, field })} placeholder={scopes} ariaLabel={`${label} field`} mono />
      <Select value={leaf.op} onChange={(op) => onChange({ ...leaf, op })} options={OPS.map((o) => ({ value: o, label: OP_LABEL[o] }))} ariaLabel={`${label} operator`} />
      {leaf.op === 'exists' || leaf.op === 'not_exists'
        ? <span />
        : <TextInput value={leaf.value} onChange={(value) => onChange({ ...leaf, value })} placeholder={leaf.op === 'in' ? 'a, b, c' : 'value'} ariaLabel={`${label} value`} />}
    </div>
  );
}

function OptionalLeaf({ leaf, onChange, scopes, label, toggle }: { leaf: LeafForm | null; onChange: (l: LeafForm | null) => void; scopes: string; label: string; toggle: string }): JSX.Element {
  return (
    <div className="space-y-2">
      <label className="flex items-center gap-2 text-sm text-app-text">
        <input type="checkbox" checked={leaf !== null} onChange={(e) => onChange(e.target.checked ? emptyLeaf() : null)} />
        {toggle}
      </label>
      {leaf && <LeafEditor leaf={leaf} onChange={onChange} scopes={scopes} label={label} />}
    </div>
  );
}

/** One push of a journey: the same fields as a push campaign, without buttons. */
function PushStepFields({ step, index, site, set }: { step: StepForm; index: number; site: WebsiteInstallation | undefined; set: (patch: Partial<StepForm>) => void }): JSX.Element {
  const picture = (key: 'icon' | 'image', label: string): JSX.Element => (
    <div className="space-y-1.5">
      <ImagePropertyField label={label} value={step[key]} installationId={site!.id} onCommit={(v) => set({ [key]: v })} testId={`step-${index}-push-${key}`} valueText="Your picture" />
      {step[key] && <TextLink onClick={() => set({ [key]: '' })}>Remove picture</TextLink>}
    </div>
  );
  return (
    <div className="mt-3 grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-3">
        <Field label="Title" hint="Up to about 40 characters fit everywhere"><input value={step.title} onChange={(e) => set({ title: e.target.value })} maxLength={100} className={inputClass} data-testid={`step-${index}-push-title`} /></Field>
        <Field label="Message" hint="Optional. One short sentence reads best"><textarea value={step.body} onChange={(e) => set({ body: e.target.value })} maxLength={300} rows={2} className={`${inputClass} resize-y`} data-testid={`step-${index}-push-body`} /></Field>
        {site ? (
          <>
            <PageField label="Page it opens" value={step.page} onChange={(page) => set({ page })} origin={site.origin} empty="Opens your home page." testId={`step-${index}-push-page`} />
            <div className="grid gap-4 sm:grid-cols-2">{picture('icon', 'Icon (small, square)')}{picture('image', 'Picture (optional, twice as wide as high)')}</div>
          </>
        ) : <p className="text-xs text-app-muted">Choose the website under Start to set the page it opens and its pictures.</p>}
      </div>
      <PushPreview look={{ title: step.title, body: step.body, iconUrl: step.icon, imageUrl: step.image, buttons: [] }} site={site ? new URL(site.origin).host : 'your website'} />
    </div>
  );
}

function StepEditor({ step, index, steps, templates, codeLists, fits, site, onChange, onRemove, onMove }: {
  step: StepForm; index: number; steps: StepForm[]; templates: TemplateOption[]; codeLists: CodeList[]; fits: boolean; site: WebsiteInstallation | undefined;
  onChange: (s: StepForm) => void; onRemove: () => void; onMove: (dir: -1 | 1) => void;
}): JSX.Element {
  const others = steps.filter((s) => s.id !== step.id).map((s) => ({ value: s.id, label: s.id }));
  const nextOptions = [{ value: '', label: index === steps.length - 1 ? 'End of the journey' : `The next step (${steps[index + 1]?.id})` }, ...others];
  const set = (patch: Partial<StepForm>) => onChange({ ...step, ...patch });
  return (
    <li className="rounded-md border border-app-border p-3" data-testid={`step-${index}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-app-text">{index + 1}. {step.type === 'message' ? `Send ${step.channel === 'whatsapp' ? 'WhatsApp' : 'email'}` : STEP_LABEL[step.type]}</span>
        <div className="flex gap-1">
          <Button onClick={() => onMove(-1)} disabled={index === 0}>↑</Button>
          <Button onClick={() => onMove(1)} disabled={index === steps.length - 1}>↓</Button>
          <Button kind="danger" onClick={onRemove} disabled={steps.length === 1}>Remove</Button>
        </div>
      </div>
      {!fits && (
        <p role="alert" className="mt-2 text-sm text-red-600" data-testid={`step-${index}-unfit`}>
          {step.type === 'push' ? 'A push works only in a journey that starts when someone subscribes to notifications. Remove this step.'
            : 'This step does not work here: a new subscriber is a browser, and which customer it is is not known. Remove this step.'}
        </p>
      )}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="Step id" hint="letters, digits, - and _"><TextInput value={step.id} onChange={(id) => set({ id })} ariaLabel={`Step ${index + 1} id`} mono /></Field>
        {step.type === 'delay' && <Field label="Wait (minutes)"><TextInput value={step.minutes} onChange={(minutes) => set({ minutes })} ariaLabel={`Step ${index + 1} minutes`} /></Field>}
        {step.type === 'wait_until' && <>
          <Field label="Event"><TextInput value={step.event} onChange={(event) => set({ event })} placeholder="order_completed" ariaLabel={`Step ${index + 1} event`} mono /></Field>
          <Field label="Give up after (minutes)"><TextInput value={step.timeoutMinutes} onChange={(timeoutMinutes) => set({ timeoutMinutes })} ariaLabel={`Step ${index + 1} timeout`} /></Field>
          <Field label="If it never comes">
            <Select value={step.onTimeout} onChange={(onTimeout) => set({ onTimeout })} options={[{ value: 'next', label: 'Continue' }, { value: 'exit', label: 'End the journey' }]} ariaLabel={`Step ${index + 1} on timeout`} />
          </Field>
        </>}
        {step.type === 'message' && <>
          <Field label="Channel" hint="the template must be one of this channel">
            <Select value={step.channel} onChange={(channel) => set({ channel, template: '' })} ariaLabel={`Step ${index + 1} channel`} testId={`step-${index}-channel`}
              options={(['email', 'whatsapp'] as const).map((c) => ({ value: c, label: CHANNEL_LABEL[c] }))} />
          </Field>
          <Field label={`${CHANNEL_LABEL[step.channel]} template`}>
            <Select value={step.template} onChange={(template) => set({ template })} ariaLabel={`Step ${index + 1} template`} testId={`step-${index}-template`}
              options={(() => {
                const own = templates.filter((t) => t.channel === step.channel).map((t) => t.key);
                // A template already chosen stays visible even if it is not in the list, so the server can say why.
                const keys = step.template && !own.includes(step.template) ? [step.template, ...own] : own;
                return [{ value: '', label: own.length ? 'Choose a template' : `No ${CHANNEL_LABEL[step.channel]} templates yet` }, ...keys.map((t) => ({ value: t, label: t }))];
              })()} />
          </Field>
          <Field label="Template version" hint="empty = latest when sent"><TextInput value={step.templateVersion} onChange={(templateVersion) => set({ templateVersion })} ariaLabel={`Step ${index + 1} template version`} /></Field>
          <Field label="Purpose">
            <Select value={step.purpose} onChange={(purpose) => set({ purpose })} options={[{ value: 'marketing', label: 'Marketing' }, { value: 'transactional', label: 'Transactional' }]} ariaLabel={`Step ${index + 1} purpose`} />
          </Field>
        </>}
        {step.type === 'code' && (
          <Field label="Codes from" hint="add codes under Journeys, Discount codes">
            <Select value={step.list} onChange={(list) => set({ list })} ariaLabel={`Step ${index + 1} code list`} testId={`step-${index}-list`}
              options={[{ value: '', label: codeLists.length ? 'Choose a list' : 'No code lists yet' }, ...codeLists.map((l) => ({ value: l.id, label: `${l.name}: ${l.left.toLocaleString('en')} left, ${codeListEnd(l)}` }))]} />
          </Field>
        )}
        {step.type === 'wait_code_end' && <>
          <Field label="Days before the last day" hint="0 is the last day itself"><TextInput value={step.daysBefore} onChange={(daysBefore) => set({ daysBefore })} ariaLabel={`Step ${index + 1} days before`} /></Field>
          <Field label="At (local time)" hint="HH:MM, in your time zone"><TextInput value={step.atLocalTime} onChange={(atLocalTime) => set({ atLocalTime })} ariaLabel={`Step ${index + 1} local time`} /></Field>
        </>}
        {step.type !== 'branch' && step.type !== 'exit' && (
          <Field label="Then go to"><Select value={step.next} onChange={(next) => set({ next })} options={nextOptions} ariaLabel={`Step ${index + 1} next`} /></Field>
        )}
      </div>
      {step.type === 'code' && <p className="mt-2 text-xs text-app-muted">Each customer gets one code from a list. In the emails after this step, write <code className="font-mono">{'{{payload.code}}'}</code> for the code and <code className="font-mono">{'{{payload.code_ends}}'}</code> for its last day.</p>}
      {step.type === 'wait_code_end' && <p className="mt-2 text-xs text-app-muted">If that moment is already over when a customer gets here, the journey ends for them: a reminder would come together with the code.</p>}
      {step.type === 'push' && <PushStepFields step={step} index={index} site={site} set={set} />}
      {step.type === 'wait_until' && (
        <div className="mt-3"><OptionalLeaf leaf={step.filter} onChange={(filter) => set({ filter })} scopes="event.total" label={`Step ${index + 1} filter`} toggle="Only an event that matches" /></div>
      )}
      {step.type === 'branch' && (
        <div className="mt-3 space-y-3">
          {step.branches.map((b, k) => (
            <div key={k} className="rounded border border-app-border p-2">
              <p className="mb-2 text-xs text-app-muted">Rule {k + 1}: if</p>
              <LeafEditor leaf={b.when} onChange={(when) => set({ branches: step.branches.map((x, j) => (j === k ? { ...x, when } : x)) })} scopes="attributes.tier or reachable.whatsapp" label={`Step ${index + 1} rule ${k + 1}`} />
              <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto]">
                <Select value={b.next} onChange={(next) => set({ branches: step.branches.map((x, j) => (j === k ? { ...x, next } : x)) })}
                  options={[{ value: '', label: 'go to…' }, ...others]} ariaLabel={`Step ${index + 1} rule ${k + 1} next`} />
                <Button onClick={() => set({ branches: step.branches.filter((_, j) => j !== k) })} disabled={step.branches.length === 1}>Remove rule</Button>
              </div>
            </div>
          ))}
          <Button onClick={() => set({ branches: [...step.branches, { when: emptyLeaf(), next: '' }] })}>Add rule</Button>
          <Field label="Otherwise go to"><Select value={step.otherwise} onChange={(otherwise) => set({ otherwise })} options={[{ value: '', label: 'go to…' }, ...others]} ariaLabel={`Step ${index + 1} otherwise`} /></Field>
        </div>
      )}
    </li>
  );
}

export interface JourneyEditorProps {
  /** Create a new journey, or publish a new version of an existing one. */
  target: { kind: 'create' } | { kind: 'version'; journeyId: string; journeyName: string };
  initialDefinition?: unknown;
  /** Called with the journey's id after a successful save (the editor lives in a panel, not on its own page). */
  onSaved: (journeyId: string) => void;
}

export function JourneyEditor({ target, initialDefinition, onSaved }: JourneyEditorProps): JSX.Element {
  const qc = useQueryClient();
  const start = useMemo(() => (initialDefinition === undefined ? { ok: true as const, form: emptyForm() } : definitionToForm(initialDefinition)), [initialDefinition]);
  const [form, setForm] = useState<JourneyForm>(start.ok ? start.form : emptyForm());
  const [mode, setMode] = useState<'form' | 'json'>(start.ok ? 'form' : 'json');
  const [json, setJson] = useState(() => JSON.stringify(start.ok ? formToDefinition(start.form) : initialDefinition, null, 2));
  const websites = useQuery({ queryKey: ['engage', 'website', 'installations'], queryFn: listWebsiteInstallations, enabled: runsForBrowsers(form.trigger.type) || form.trigger.type === 'popup_answered' });
  const sites = websites.data?.installations ?? [];
  const site = sites.find((w) => w.id === form.trigger.website);
  const popups = useQuery({ queryKey: ['engage', 'website', 'popup-campaigns', site?.id], queryFn: () => listPopupCampaigns(site!.id), enabled: form.trigger.type === 'popup_answered' && Boolean(site) });
  const codeLists = useQuery({ queryKey: codeListsKey, queryFn: listCodeLists, enabled: form.steps.some((s) => s.type === 'code') });
  const [jsonNote, setJsonNote] = useState<string | null>(start.ok ? null : start.reason);
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [issues, setIssues] = useState<Issue[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const templates = useQuery({ queryKey: ['engage', 'templates'], queryFn: listTemplates });
  const segments = useQuery({ queryKey: ['engage', 'segments'], queryFn: listSegments });

  const definition = (): unknown => {
    if (mode === 'form') return formToDefinition(form, site?.origin);
    try { return JSON.parse(json); } catch { throw new ApiIssues('The JSON is not valid', [{ path: '(json)', message: 'This is not valid JSON.' }]); }
  };
  const toJson = () => { setJson(JSON.stringify(formToDefinition(form, site?.origin), null, 2)); setJsonNote(null); setMode('json'); };
  const toForm = () => {
    let parsed: unknown;
    try { parsed = JSON.parse(json); } catch { setJsonNote('This is not valid JSON.'); return; }
    const r = definitionToForm(parsed);
    if (!r.ok) { setJsonNote(`${r.reason} Keep editing it as JSON.`); return; }
    setForm(r.form); setMode('form'); setJsonNote(null);
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setIssues([]); setMessage(null);
    try { await fn(); } catch (err) {
      if (err instanceof ApiIssues) { setIssues(err.issues.length ? err.issues : [{ path: '(root)', message: err.message }]); return; }
      const status = (err as { status?: number }).status;
      setMessage(status === 403 ? 'Only a tenant admin can save journeys.' : (err as Error).message);
    } finally { setBusy(false); }
  };
  const validate = () => run(async () => {
    const r = await validateJourney(definition());
    if (r.ok) setMessage('The journey is valid.'); else setIssues(r.errors);
  });
  const save = () => run(async () => {
    if (target.kind === 'create') {
      const r = await createJourney({ key: key.trim(), name: name.trim(), definition: definition() });
      await qc.invalidateQueries({ queryKey: ['engage', 'journeys'] });
      onSaved(r.journey.id);
    } else {
      await addJourneyVersion(target.journeyId, definition());
      await qc.invalidateQueries({ queryKey: ['engage', 'journeys'] });
      await qc.invalidateQueries({ queryKey: ['engage', 'journey', target.journeyId] });
      onSaved(target.journeyId);
    }
  });

  const t = form.trigger;
  const setTrigger = (patch: Partial<JourneyForm['trigger']>) => setForm({ ...form, trigger: { ...t, ...patch } });
  // The wait that a new journey starts with is nobody's work: a push takes its place, and the other way round.
  const setTriggerType = (type: JourneyForm['trigger']['type']) => {
    const [only] = form.steps;
    const untouched = form.steps.length === 1 && only && ((only.id === 'wait' && only.type === 'delay' && only.minutes === '60') || (only.type === 'push' && !only.title && !only.body));
    setForm({ ...form, trigger: { ...t, type }, ...(untouched ? { steps: runsForBrowsers(type) ? [newStep('push', [])] : emptyForm().steps } : {}) });
  };
  const forBrowser = runsForBrowsers(t.type);
  const forCart = t.type === 'cart_left';
  const forAnswer = t.type === 'popup_answered';
  const setStep = (i: number, s: StepForm) => setForm({ ...form, steps: form.steps.map((x, j) => (j === i ? s : x)) });
  const move = (i: number, dir: -1 | 1) => {
    const steps = [...form.steps];
    const [s] = steps.splice(i, 1);
    steps.splice(i + dir, 0, s!);
    setForm({ ...form, steps });
  };
  const segmentOptions = segments.data ?? [];
  const chosenSegment = segmentOptions.find((s) => s.key === t.segment);

  return (
    <div className="space-y-4" data-testid="journey-editor">
      {target.kind === 'create' && (
        <Card title="Journey">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name"><TextInput value={name} onChange={setName} placeholder="Cart abandonment" ariaLabel="Journey name" /></Field>
            <Field label="Key" hint="used by the API trigger; lowercase, - and _"><TextInput value={key} onChange={setKey} placeholder="cart-abandonment" ariaLabel="Journey key" mono /></Field>
          </div>
        </Card>
      )}

      <div className="flex gap-2" role="tablist">
        <Button kind={mode === 'form' ? 'primary' : 'secondary'} onClick={() => (mode === 'json' ? toForm() : undefined)}>Form</Button>
        <Button kind={mode === 'json' ? 'primary' : 'secondary'} onClick={() => (mode === 'form' ? toJson() : undefined)}>JSON</Button>
      </div>

      {mode === 'json' ? (
        <Card title="Definition (JSON)">
          {jsonNote && <p className="mb-2 text-sm text-amber-700">{jsonNote}</p>}
          <textarea value={json} onChange={(e) => setJson(e.target.value)} rows={24} spellCheck={false} aria-label="Journey definition JSON"
            className={`${inputClass} font-mono text-xs`} />
        </Card>
      ) : (
        <>
          <Card title="Start">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Starts when">
                <Select value={t.type} onChange={setTriggerType} ariaLabel="Trigger" testId="trigger-type"
                  options={[{ value: 'event', label: 'An event arrives' }, { value: 'api', label: 'Your system calls the trigger API' }, { value: 'segment', label: 'On a schedule, for a segment' }, { value: 'date_attribute', label: "Around a date in the customer's record" }, { value: 'popup_answered', label: 'Someone sends the form of a pop-up' }, { value: 'push_subscribed', label: 'Someone subscribes to notifications' }, { value: 'cart_left', label: 'A subscriber leaves a cart on the website' }]} />
              </Field>
              {t.type === 'event' && <Field label="Event"><TextInput value={t.event} onChange={(event) => setTrigger({ event })} placeholder="cart_updated" ariaLabel="Trigger event" mono /></Field>}
              {(forBrowser || forAnswer) && (
                <Field label="Website">
                  <Select value={t.website} onChange={(website) => setTrigger({ website, popup: '' })} ariaLabel="Website" testId="trigger-website"
                    options={[{ value: '', label: websites.isPending ? 'Loading…' : sites.length ? 'Choose a website' : 'No websites yet' }, ...sites.map((w) => ({ value: w.id, label: new URL(w.origin).host }))]} />
                </Field>
              )}
              {forCart && <Field label="Minutes after the last visit" hint="15 to 1440"><TextInput value={t.afterMinutes} onChange={(afterMinutes) => setTrigger({ afterMinutes })} ariaLabel="Minutes after the last visit" /></Field>}
              {forAnswer && site && (
                <Field label="Pop-up">
                  <Select value={t.popup} onChange={(popup) => setTrigger({ popup })} ariaLabel="Pop-up" testId="trigger-popup"
                    options={[{ value: '', label: popups.isPending ? 'Loading…' : popups.data?.length ? 'Choose a pop-up' : 'No pop-ups yet' }, ...(popups.data ?? []).map((p) => ({ value: p.id, label: p.name }))]} />
                </Field>
              )}
              {t.type === 'segment' && <>
                <Field label="Segment">
                  <Select value={t.segment} onChange={(segment) => setTrigger({ segment, segmentVersion: String(segmentOptions.find((s) => s.key === segment)?.latestVersion ?? 1) })} ariaLabel="Segment"
                    options={[{ value: '', label: segmentOptions.length ? 'Choose a segment' : 'No segments yet' }, ...segmentOptions.map((s) => ({ value: s.key, label: s.name }))]} />
                </Field>
                <Field label="Segment version" hint="pinned: a new audience needs a new journey version">
                  <Select value={t.segmentVersion} onChange={(segmentVersion) => setTrigger({ segmentVersion })} ariaLabel="Segment version"
                    options={Array.from({ length: Math.max(chosenSegment?.latestVersion ?? 0, Number(t.segmentVersion) || 1) }, (_, i) => ({ value: String(i + 1), label: `v${i + 1}` }))} />
                </Field>
                <Field label="Every (days)"><TextInput value={t.everyDays} onChange={(everyDays) => setTrigger({ everyDays })} ariaLabel="Every days" /></Field>
                <Field label="At (local time)" hint="HH:MM, in your time zone"><TextInput value={t.atLocalTime} onChange={(atLocalTime) => setTrigger({ atLocalTime })} ariaLabel="At local time" /></Field>
              </>}
              {t.type === 'date_attribute' && <>
                <Field label="Date attribute" hint="the customer attribute that holds the date, as YYYY-MM-DD, for example anniversary_date"><TextInput value={t.attribute} onChange={(attribute) => setTrigger({ attribute })} placeholder="anniversary_date" ariaLabel="Date attribute" mono /></Field>
                <Field label="Days from the date" hint="negative is before (-7: a week before), 0 on the day, positive after"><TextInput value={t.offsetDays} onChange={(offsetDays) => setTrigger({ offsetDays })} ariaLabel="Days from the date" /></Field>
                <Field label="At (local time)" hint="HH:MM, in your time zone"><TextInput value={t.atLocalTime} onChange={(atLocalTime) => setTrigger({ atLocalTime })} ariaLabel="At local time" /></Field>
              </>}
            </div>
            {forCart && <p className="mt-2 text-xs text-app-muted" data-testid="cart-trigger-note">Runs for a subscriber who put something in the cart and has not been on the website for that long. An order or an emptied cart ends it, always. Your quiet hours and weekly limit count here too. The website has to report <code className="font-mono">cart_add</code> and <code className="font-mono">order_completed</code> before you can activate it.</p>}
            {forBrowser && !forCart && <p className="mt-2 text-xs text-app-muted" data-testid="push-trigger-note">Runs for each browser that subscribes after you activate it. It can wait, send a push and end. Your quiet hours and weekly limit count here too.</p>}
            {forAnswer && <p className="mt-2 text-xs text-app-muted" data-testid="popup-trigger-note">Runs for the customer whose form is saved after you activate it. An email reaches only those who agreed to emails, so start with a branch on <code className="font-mono">reachable.email</code>.</p>}
            {t.type === 'date_attribute' && <p className="mt-2 text-xs text-app-muted" data-testid="date-trigger-note">Runs once a day. Each customer is enrolled once per year, around the month and day of that date (the year does not matter). A date that was missed is not made up later.</p>}
            {t.type === 'event' && <div className="mt-3"><OptionalLeaf leaf={t.filter} onChange={(filter) => setTrigger({ filter })} scopes="event.total or attributes.tier" label="Trigger filter" toggle="Only when the event or customer matches" /></div>}
            {t.type === 'api' && <p className="mt-2 text-xs text-app-muted">POST /v1/journeys/&lt;key&gt;/trigger with an idempotency key starts it for one customer.</p>}
          </Card>

          {!forBrowser && <Card title="Stop early">
            <p className="mb-2 text-xs text-app-muted">If one of these events happens after the customer entered (for example an order), the journey ends for them.</p>
            <ul className="space-y-2">
              {form.exitEvents.map((e, i) => (
                <li key={i} className="flex gap-2">
                  <TextInput value={e} onChange={(v) => setForm({ ...form, exitEvents: form.exitEvents.map((x, j) => (j === i ? v : x)) })} ariaLabel={`Exit event ${i + 1}`} mono />
                  <Button onClick={() => setForm({ ...form, exitEvents: form.exitEvents.filter((_, j) => j !== i) })}>Remove</Button>
                </li>
              ))}
            </ul>
            <div className="mt-2"><Button onClick={() => setForm({ ...form, exitEvents: [...form.exitEvents, 'order_completed'] })}>Add exit event</Button></div>
          </Card>}

          <Card title="Settings">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={forCart ? 'Does it start again with the next cart?' : forBrowser ? 'Does someone who subscribes again get it again?' : 'Can a customer enter again?'}>
                <Select value={t.type === 'date_attribute' ? 'after_exit' : form.reEntry} onChange={(reEntry) => setForm({ ...form, reEntry })} ariaLabel="Re-entry" disabled={t.type === 'date_attribute'}
                  options={[{ value: 'never', label: 'No, once only' }, { value: 'after_exit', label: 'Yes, after the previous time ended' }]} />
                {t.type === 'date_attribute' && <p className="mt-1 text-xs text-app-muted" data-testid="reentry-note">A date comes round every year, so customers can enter again.</p>}
              </Field>
              {!forBrowser && !forAnswer && <Field label="Holdout (%)" hint="0–50; they get no messages, to measure the effect">
                <TextInput value={form.holdoutPercent} onChange={(holdoutPercent) => setForm({ ...form, holdoutPercent })} ariaLabel="Holdout percent" />
              </Field>}
            </div>
          </Card>

          <Card title="Steps">
            {!forBrowser && <p className="mb-3 text-xs text-app-muted">
              A branch can ask about the customer's channels: <code className="font-mono">reachable.whatsapp</code> is true when a WhatsApp
              marketing message could reach them (consent, a number, not stopped); <code className="font-mono">consent.email</code> is granted or revoked.
              Every message still goes through the send gate.
            </p>}
            <ol className="space-y-3">
              {form.steps.map((s, i) => (
                <StepEditor key={i} step={s} index={i} steps={form.steps} templates={(templates.data ?? []).map((x) => ({ key: x.key, channel: x.channel }))} codeLists={codeLists.data ?? []} fits={stepFits(s.type, t.type)} site={site}
                  onChange={(n) => setStep(i, n)} onRemove={() => setForm({ ...form, steps: form.steps.filter((_, j) => j !== i) })} onMove={(d) => move(i, d)} />
              ))}
            </ol>
            <div className="mt-3 flex flex-wrap gap-2">
              {STEP_TYPES.filter((type) => stepFits(type, t.type)).map((type) => (
                <Button key={type} onClick={() => setForm({ ...form, steps: [...form.steps, newStep(type, form.steps)] })} testId={`add-${type}`}>+ {STEP_LABEL[type]}</Button>
              ))}
              {!forBrowser && <Button onClick={() => setForm({ ...form, steps: [...form.steps, ...whatsappOrEmailSteps(form.steps)] })} testId="add-whatsapp-or-email">+ WhatsApp, else email</Button>}
            </div>
          </Card>
        </>
      )}

      <Issues issues={issues} />
      {message && <p role="status" className="text-sm text-app-text">{message}</p>}
      <div className="flex flex-wrap gap-2">
        <Button onClick={validate} disabled={busy}>Check</Button>
        <Button kind="primary" onClick={save} disabled={busy} testId="save-journey">
          {target.kind === 'create' ? 'Save as draft' : `Save as a new version of ${target.journeyName}`}
        </Button>
      </div>
      <p className="text-xs text-app-muted">Saved versions are drafts. Nothing runs until a tenant admin approves and activates the version.</p>
    </div>
  );
}
