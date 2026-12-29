import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { WebsiteLook } from './WebsiteLook';
import {
  activateWebsite, addTestBrowser, checkWebsiteVerification, createWebsiteInstallation, disableWebsite, getWebsiteSetup, issueWebsiteChallenge,
  issueWebsiteSiteKey, listTestBrowsers, removeTestBrowser, setWebsiteMode, type WebsiteChallenge, type WebsiteEnvironment, type WebsiteInstallation, type WebsiteSetupDetail,
} from './websiteApi';
import { Button, Card, ErrorLine, Field, Select, TextInput, formatTime } from './ui';

/** Adding a website and taking it live: address, proof of ownership, site code, on/off, test or live. */

const RENEW_SOON_MS = 7 * 24 * 60 * 60 * 1000;

/** What a person types ("shop.com/tr") as the exact origin the server stores, or null when it is not a web address. */
export function originFrom(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.username || url.password) return null;
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    if (!local && !url.hostname.includes('.')) return null;
    if (!local) url.protocol = 'https:';
    return url.origin;
  } catch {
    return null;
  }
}

/** The languages of the consent bar's own words, as the SDK knows them (`sdk/src/bannerCopy.ts`), or no bar. */
export type ConsentBarChoice = 'none' | 'en' | 'tr';
const CONSENT_BAR_OPTIONS: ReadonlyArray<{ value: ConsentBarChoice; label: string }> = [
  { value: 'none', label: 'Do not show it' }, { value: 'en', label: 'Show it in English' }, { value: 'tr', label: 'Show it in Turkish' },
];

/** The line that shows the consent bar. The runtime ignores it before `init`. */
export const consentBarLine = (locale: 'en' | 'tr'): string => `Messign('consentBanner', { locale: '${locale}' });`;

/**
 * The code a shop pastes. `init` has to be queued before `consentBanner` and `popups`, because the runtime ignores both
 * until a site key is active, and the loader queues its own `init` last. So the key goes in the inline part, not on the
 * loader tag. `page` reports the visit, once the visitor has allowed analytics: "has been here before" and conditions about
 * viewed pages need it.
 */
export function siteSnippet(siteKey: string, environment: WebsiteEnvironment, consentBar: ConsentBarChoice = 'none'): string {
  const loader = environment === 'development' ? 'http://127.0.0.1:3000/sdk/v1-dev/loader.js' : 'https://www.messign.com/sdk/v1/loader.js';
  return `<script>
  window.Messign = window.Messign || function () {
    (Messign.q = Messign.q || []).push(arguments);
  };
  Messign('init', { siteKey: '${siteKey}' });${consentBar === 'none' ? '' : `\n  ${consentBarLine(consentBar)}`}
  Messign('popups');
  Messign('page');
</script>
<script async src="${loader}"></script>`;
}

/** Opening this once makes that browser a test browser. The id sits after the #, so it is not sent to the shop's server. */
export function testBrowserLink(origin: string, browserId: string): string {
  return `${origin}/#messign_test_browser=${browserId}`;
}

const CHECK_MESSAGE: Record<string, string> = {
  absent: 'The record was not found yet. DNS changes can take a while to spread. Check the name and value, then try again later.',
  ambiguous: 'More than one Messign record was found. Remove the old ones and keep only the value shown here.',
  mismatch: 'A code was found, but it is not the current one. Replace it with the latest code.',
  challenge_replaced: 'A newer code was created during the check. Use the newest code.',
  lookup_failed: 'Messign could not reach the site or its DNS. Try again in a few minutes.',
  no_address: 'This domain does not point to a website yet.',
  blocked_address: 'This domain points to a private address that Messign cannot reach. Use the DNS record.',
  rebinding: 'The address of this domain changed during the check. Try again, or use the DNS record.',
  redirect: 'The file address redirects somewhere else. It must open directly at the address shown, or use the DNS record.',
  too_large: 'The file has more in it than the code. It must contain only the code.',
  timeout: 'The site took too long to answer. Try again.',
  http_404: 'The file was not found at that address.',
};
const checkMessage = (code: string): string =>
  CHECK_MESSAGE[code] ?? (code.startsWith('http_') ? `The site answered with error ${code.slice(5)} instead of the file.` : 'The check did not pass. Try again.');

const ERROR_MESSAGE: Record<string, string> = {
  installation_exists: 'This website has already been added.',
  origin_invalid: 'Enter the address of a public website, for example www.shop.com.',
  environment_unset: 'Adding websites is not switched on for this Messign server.',
  challenge_throttled: 'A code was created a moment ago. Wait 10 seconds and try again.',
  check_throttled: 'A check just ran. Wait 10 seconds and try again.',
  challenge_missing: 'Create a code first.',
  challenge_expired: 'That code has expired. Create a new one.',
  verification_required: 'Prove you own the domain first.',
  not_active: 'Turn the website on first.',
  disabled: 'Turn the website on first.',
  origin_active_elsewhere: 'This website is already turned on in another Messign account.',
};
function SetupError({ error }: { error: unknown }): JSX.Element | null {
  const code = (error as { body?: { code?: string } } | null)?.body?.code;
  return <ErrorLine error={code && ERROR_MESSAGE[code] ? new Error(ERROR_MESSAGE[code]) : error} />;
}

function CopyBlock({ label, value, testId }: { label: string; value: string; testId: string }): JSX.Element {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = async (): Promise<void> => {
    try { await navigator.clipboard.writeText(value); setState('copied'); } catch { setState('failed'); }
  };
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-app-muted">{label}</span>
        <Button onClick={() => { void copy(); }} testId={`${testId}-copy`}>{state === 'copied' ? 'Copied' : 'Copy'}</Button>
      </div>
      <pre data-testid={testId} className="mt-1 overflow-x-auto whitespace-pre-wrap break-all rounded-md border border-app-border bg-app-muted/10 p-2 font-mono text-xs text-app-text">{value}</pre>
      {state === 'failed' && <p role="alert" className="mt-1 text-xs text-red-600">Copying was blocked by the browser. Select the text and copy it.</p>}
    </div>
  );
}

function Confirm({ text, action, onConfirm, onCancel, pending, testId, kind = 'danger' }: {
  text: string; action: string; onConfirm: () => void; onCancel: () => void; pending: boolean; testId: string; kind?: 'danger' | 'primary';
}): JSX.Element {
  return (
    <div role="group" aria-label={action} className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-3">
      <p className="text-sm text-app-text">{text}</p>
      <div className="flex flex-wrap gap-2">
        <Button kind={kind} onClick={onConfirm} disabled={pending} testId={testId}>{action}</Button>
        <Button onClick={onCancel} disabled={pending}>Cancel</Button>
      </div>
    </div>
  );
}

export function AddWebsite({ environment, first, onAdded, onCancel }: {
  environment: WebsiteEnvironment | null; first: boolean; onAdded: (site: WebsiteInstallation) => void; onCancel?: () => void;
}): JSX.Element {
  const qc = useQueryClient();
  const [address, setAddress] = useState('');
  const [name, setName] = useState('');
  const origin = originFrom(address);
  const create = useMutation({
    mutationFn: (input: { origin: string; environment: WebsiteEnvironment }) =>
      createWebsiteInstallation({ ...input, ...(name.trim() ? { label: name.trim() } : {}) }),
    onSuccess: async (site) => {
      // The list has to hold the new website before it is selected, or its Setup screen has nothing to show.
      await qc.invalidateQueries({ queryKey: ['engage', 'website', 'installations'] });
      onAdded(site);
    },
  });
  if (!environment) {
    return (
      <Card title="Add website">
        <p data-testid="website-add-off" className="text-sm text-app-text">
          Adding websites is not switched on for this Messign server. Ask your Messign contact to set <code className="text-xs">ENGAGE_WEBSITE_ENVIRONMENT</code>.
        </p>
      </Card>
    );
  }
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (origin && !create.isPending) create.mutate({ origin, environment });
  };
  return (
    <Card title={first ? 'Add your website' : 'Add website'}>
      <form onSubmit={submit} className="max-w-xl space-y-3" data-testid="website-add-form">
        {first && <p className="text-sm text-app-muted">Pop-ups, push messages and visitor consent belong to a website. Add yours to start. You can design pop-ups before the site is connected.</p>}
        <Field label="Website address">
          <TextInput value={address} onChange={setAddress} placeholder="www.shop.com" testId="website-add-address" />
        </Field>
        {address.trim() !== '' && (origin
          ? <p className="text-xs text-app-muted" data-testid="website-add-origin">Messign will work on pages at <strong className="text-app-text">{origin}</strong>. An address with and without www counts as two websites, so use the one visitors see.</p>
          : <p className="text-xs text-red-600" data-testid="website-add-invalid">Enter a web address, for example www.shop.com.</p>)}
        <Field label="Name" hint="Optional">
          <TextInput value={name} onChange={setName} placeholder="My shop" testId="website-add-name" />
        </Field>
        <SetupError error={create.error} />
        <div className="flex gap-2">
          <Button type="submit" kind="primary" disabled={!origin || create.isPending} testId="website-add-submit">{create.isPending ? 'Adding…' : 'Add website'}</Button>
          {onCancel && <Button onClick={onCancel} disabled={create.isPending}>Cancel</Button>}
        </div>
      </form>
    </Card>
  );
}

function StepState({ done, children }: { done: boolean; children: ReactNode }): JSX.Element {
  return <span className={`text-xs font-medium ${done ? 'text-emerald-700' : 'text-amber-700'}`}>{children}</span>;
}

/** Reads the clock once a minute, so a window that closes while the screen is open is not shown as open. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  return now;
}
const isAfter = (value: string | null, now: number): boolean => value !== null && new Date(value).getTime() > now;

const PROOF: Record<'dns' | 'file', string> = { dns: 'DNS record', file: 'file on the site' };
/** What keeps a verified website verified. Renewal starts 14 days before the end, so inside the last 7 it has not worked for a week. */
function renewalText(site: WebsiteSetupDetail, soon: boolean): string {
  const lapse = 'or pop-ups stop showing and push campaigns wait';
  if (!site.verificationMethod) return `Verify again before then, ${lapse}.`;
  if (site.status === 'disabled') return 'Messign does not renew this while the website is off.';
  const proof = PROOF[site.verificationMethod];
  if (soon) return `Messign has not been able to renew this. Make sure the ${proof} is in place as it was, and Messign checks again within a few hours, or verify again with a new code. Do this before then, ${lapse}.`;
  return `Messign renews this by itself as long as the ${proof} stays in place, so do not remove it.`;
}

function OwnershipStep({ site, verified, now }: { site: WebsiteSetupDetail; verified: boolean; now: number }): JSX.Element {
  const qc = useQueryClient();
  const [method, setMethod] = useState<'dns' | 'file'>('dns');
  const [challenge, setChallenge] = useState<WebsiteChallenge | null>(null);
  const refresh = (): Promise<void> => qc.invalidateQueries({ queryKey: ['engage', 'website'] });
  const check = useMutation({ mutationFn: () => checkWebsiteVerification(site.id, method), onSuccess: async (r) => { if (r.passed) setChallenge(null); await refresh(); } });
  const issue = useMutation({ mutationFn: () => issueWebsiteChallenge(site.id), onSuccess: async (c) => { check.reset(); setChallenge(c); await refresh(); } });

  const renewSoon = verified && !isAfter(site.verificationExpiresAt, now + RENEW_SOON_MS);
  // The code itself is shown once. After a reload the server still holds its hash, so a record already in place can be checked.
  const pendingCode = challenge !== null || (!verified && isAfter(site.challengeExpiresAt, now));
  const busy = issue.isPending || check.isPending;
  return (
    <Card title="1. Prove you own the domain" actions={<StepState done={verified}>{verified ? 'Verified' : site.verificationExpiresAt ? 'Expired' : 'To do'}</StepState>}>
      <div className="space-y-3" data-testid="setup-ownership">
        {verified && (
          <p className={`text-sm ${renewSoon ? 'text-amber-800' : 'text-app-text'}`} data-testid="setup-verified-until">
            Verified until {formatTime(site.verificationExpiresAt)}. {renewalText(site, renewSoon)}
          </p>
        )}
        {!verified && !pendingCode && (
          <p className="text-sm text-app-text">
            {site.verificationExpiresAt ? 'The last proof has expired, so pop-ups do not show on the site. Create a new code to verify again.' : 'Messign gives you a code to put in your DNS settings or in a file on the site, then checks that it is there.'}
          </p>
        )}
        {challenge && (
          <div className="space-y-3">
            <Field label="How do you want to verify?">
              <Select value={method} onChange={(m) => { check.reset(); setMethod(m); }} testId="setup-method"
                options={[{ value: 'dns', label: 'Add a DNS record' }, { value: 'file', label: 'Upload a file to the site' }]} />
            </Field>
            {method === 'dns' ? (
              <>
                <p className="text-sm text-app-text">At your domain provider, add a <strong>TXT</strong> record with this name and value. Some providers add your domain to the name for you; if so, leave that part out.</p>
                <CopyBlock label="Name" value={challenge.dnsName} testId="setup-dns-name" />
                <CopyBlock label="Value" value={challenge.dnsValue} testId="setup-dns-value" />
              </>
            ) : (
              <>
                <p className="text-sm text-app-text">Create a text file that contains only this code, and make it open at this address.</p>
                <CopyBlock label="Address" value={challenge.fileUrl} testId="setup-file-url" />
                <CopyBlock label="File content" value={challenge.challengeToken} testId="setup-file-content" />
              </>
            )}
            <p className="text-xs text-app-muted">Check the code before {formatTime(challenge.expiresAt)}. It is shown only once. Leave it in place after it passes: Messign looks for it again to keep the website verified.</p>
          </div>
        )}
        {!challenge && pendingCode && (
          <div className="space-y-2" data-testid="setup-code-pending">
            <p className="text-sm text-app-text">A code was created earlier and can be checked until {formatTime(site.challengeExpiresAt)}. If it is already in place, check it now. If you no longer have it, create a new one.</p>
            <Field label="Where did you put it?">
              <Select value={method} onChange={(m) => { check.reset(); setMethod(m); }} testId="setup-method" options={[{ value: 'dns', label: 'DNS record' }, { value: 'file', label: 'File on the site' }]} />
            </Field>
          </div>
        )}
        {check.data && !check.data.passed && <p role="alert" className="text-sm text-red-600" data-testid="setup-check-failed">{checkMessage(check.data.code)}</p>}
        <SetupError error={check.error ?? issue.error} />
        <div className="flex flex-wrap gap-2">
          {pendingCode && <Button kind="primary" onClick={() => { issue.reset(); check.mutate(); }} disabled={busy} testId="setup-check">{check.isPending ? 'Checking…' : 'Check now'}</Button>}
          <Button kind={pendingCode || verified ? 'secondary' : 'primary'} onClick={() => { check.reset(); issue.mutate(); }} disabled={busy} testId="setup-issue">
            {pendingCode ? 'Create a new code' : verified ? 'Verify again' : 'Create a code'}
          </Button>
        </div>
      </div>
    </Card>
  );
}

/** Only changes the text of the code on screen. It never asks the server for anything, so the site key stays as it is. */
function ConsentBarField({ value, onChange }: { value: ConsentBarChoice; onChange: (v: ConsentBarChoice) => void }): JSX.Element {
  return (
    <div className="space-y-1" data-testid="setup-consent-bar">
      <Field label="Consent bar">
        <Select value={value} onChange={onChange} testId="setup-consent-bar-choice" options={CONSENT_BAR_OPTIONS} />
      </Field>
      <p className="text-xs text-app-muted">
        The bar asks visitors for their privacy choices. It shows nothing until you publish a policy in Consent policies. After that, every visitor sees it while the website is on, in test mode too. The language is for the bar's own words; your policy text is shown as you wrote it.
      </p>
    </div>
  );
}

/** A browser accepts a push worker only from the site itself, so this one file cannot come from Messign's own address. */
function PushFile({ origin }: { origin: string }): JSX.Element {
  return (
    <section aria-labelledby="setup-push-title" className="space-y-2 border-t border-app-border pt-3" data-testid="setup-push">
      <h4 id="setup-push-title" className="text-sm font-medium text-app-text">Push notifications <span className="font-normal text-app-muted">(optional)</span></h4>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-app-text">
        <li>
          <a href="/sdk/v1/push-sw.js" download="messign-push-sw.js" className="font-medium text-app-text underline" data-testid="setup-push-download">Download the notification file</a>{' '}
          and put it on your site, so that it opens at <code className="break-all text-xs">{origin}/messign-push-sw.js</code>.
        </li>
        <li>Show the consent bar, and publish a policy that includes Essential and Website marketing.</li>
        <li>Turn on a pop-up made from the template &ldquo;Push opt-in prompt&rdquo;. Visitors who accepted website marketing see it, and its button asks their browser for permission.</li>
      </ol>
      <div className="space-y-1 text-xs text-app-muted" data-testid="setup-push-iphone">
        <p>
          <strong className="font-medium text-app-text">iPhone and iPad:</strong> Apple allows notifications only for a site that was added to the Home Screen. The pop-up shows visitors the steps. From iOS 26 this needs nothing from you.
          For iOS 16.4 to 18 your pages must also link a web app manifest with <code>&quot;display&quot;: &quot;standalone&quot;</code>. Without one, the pop-up does not appear there, because the icon would only open Safari.
        </p>
        <p>Your site already has the notification file? Download it again and replace it: the new one keeps a subscription alive when the browser changes it.</p>
      </div>
    </section>
  );
}

function SiteCodeStep({ site }: { site: WebsiteSetupDetail }): JSX.Element {
  const qc = useQueryClient();
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [consentBar, setConsentBar] = useState<ConsentBarChoice>('none');
  const [confirming, setConfirming] = useState(false);
  const active = site.keys.find((k) => k.revokedAt === null) ?? null;
  const issue = useMutation({
    mutationFn: () => issueWebsiteSiteKey(site.id),
    onSuccess: async (key) => {
      setSiteKey(key);
      setConfirming(false);
      await qc.invalidateQueries({ queryKey: ['engage', 'website', 'setup', site.id] });
    },
  });
  return (
    <Card title="2. Add Messign to the site" actions={<StepState done={Boolean(active?.lastUsedAt)}>{active?.lastUsedAt ? 'Connected' : active ? 'Waiting for the site' : 'To do'}</StepState>}>
      <div className="space-y-3" data-testid="setup-code">
        {!active && !siteKey && <p className="text-sm text-app-text">Create the code to paste into your site. It loads Messign and shows the pop-ups you turn on.</p>}
        {siteKey && (
          <>
            <p className="text-sm text-app-text">Paste this before <code className="text-xs">&lt;/head&gt;</code> on every page. <strong>Copy it now:</strong> it is shown only once.</p>
            <ConsentBarField value={consentBar} onChange={setConsentBar} />
            <CopyBlock label="Site code" value={siteSnippet(siteKey, site.environment, consentBar)} testId="setup-snippet" />
            <p className="text-xs text-app-muted">
              This shows pop-ups{consentBar === 'none' ? '' : ' and the consent bar'}.
              If the site has a Content Security Policy, it must allow this inline script, www.messign.com and the Messign API.
            </p>
          </>
        )}
        {active && (
          <p className="text-sm text-app-muted" data-testid="setup-key">
            Site key <code className="font-mono text-xs text-app-text">{active.prefix}…</code>, created {formatTime(active.createdAt)}. {active.lastUsedAt ? `Last seen on the site ${formatTime(active.lastUsedAt)}.` : 'Not seen on the site yet.'}
          </p>
        )}
        {active && !siteKey && (
          <>
            <ConsentBarField value={consentBar} onChange={setConsentBar} />
            {consentBar !== 'none' && (
              <>
                <p className="text-sm text-app-text">Add this line right after the <code className="text-xs">init</code> line in the code already on your site. If there is a <code className="text-xs">consentBanner</code> line, replace it. You do not need a new key.</p>
                <CopyBlock label="Line to add" value={consentBarLine(consentBar)} testId="setup-consent-bar-line" />
              </>
            )}
          </>
        )}
        <PushFile origin={site.origin} />
        <SetupError error={issue.error} />
        {confirming ? (
          <Confirm text="The code now on your site stops working straight away, until you paste the new one." action="Replace the code" testId="setup-key-confirm"
            onConfirm={() => issue.mutate()} onCancel={() => setConfirming(false)} pending={issue.isPending} />
        ) : (
          <Button kind={active ? 'secondary' : 'primary'} disabled={issue.isPending} testId="setup-key-create" onClick={() => { if (active) setConfirming(true); else issue.mutate(); }}>
            {active ? 'Lost the code? Create a new one' : 'Create the code'}
          </Button>
        )}
      </div>
    </Card>
  );
}

function SwitchStep({ site, verified }: { site: WebsiteSetupDetail; verified: boolean }): JSX.Element {
  const qc = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const on = site.status === 'active';
  const change = useMutation({
    mutationFn: () => (on ? disableWebsite(site.id) : activateWebsite(site.id)),
    onSuccess: async () => { setConfirming(false); await qc.invalidateQueries({ queryKey: ['engage', 'website'] }); },
  });
  return (
    <Card title="3. Turn the website on" actions={<StepState done={on && verified}>{on ? (verified ? 'On' : 'Paused until verified') : 'Off'}</StepState>}>
      <div className="space-y-3" data-testid="setup-switch">
        <p className="text-sm text-app-text">
          {on ? 'Messign is working on this site. Step 4 decides who sees the pop-ups you activate.'
            : 'While it is off, no pop-ups show on the site and push campaigns wait. It starts in test mode, so visitors see no pop-ups until you go live.'}
        </p>
        {!on && !verified && <p className="text-sm text-app-muted">Finish step 1 to turn it on.</p>}
        <SetupError error={change.error} />
        {confirming ? (
          <Confirm text="Pop-ups stop on this site and push campaigns wait, including messages already queued, until you turn it on again. It then starts in test mode, so you will need to go live again." action="Turn off" testId="setup-off-confirm"
            onConfirm={() => change.mutate()} onCancel={() => setConfirming(false)} pending={change.isPending} />
        ) : (
          <Button kind={on ? 'secondary' : 'primary'} disabled={change.isPending || (!on && !verified)} testId={on ? 'setup-turn-off' : 'setup-turn-on'}
            onClick={() => { if (on) setConfirming(true); else change.mutate(); }}>
            {on ? 'Turn off' : 'Turn on'}
          </Button>
        )}
      </div>
    </Card>
  );
}

function TestBrowsers({ site }: { site: WebsiteSetupDetail }): JSX.Element {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [link, setLink] = useState<string | null>(null);
  const queryKey = ['engage', 'website', 'test-browsers', site.id];
  const list = useQuery({ queryKey, queryFn: () => listTestBrowsers(site.id) });
  const refresh = (): Promise<void> => qc.invalidateQueries({ queryKey });
  const add = useMutation({
    mutationFn: () => addTestBrowser(site.id, name.trim()),
    onSuccess: async (browserId) => { setLink(testBrowserLink(site.origin, browserId)); setName(''); await refresh(); },
  });
  const remove = useMutation({ mutationFn: (enrollmentId: string) => removeTestBrowser(site.id, enrollmentId), onSuccess: async () => { setLink(null); await refresh(); } });
  const browsers = (list.data ?? []).filter((b) => b.revokedAt === null);
  const submit = (e: FormEvent): void => { e.preventDefault(); if (!add.isPending) add.mutate(); };
  return (
    <section aria-labelledby="setup-browsers-title" className="space-y-3 border-t border-app-border pt-3" data-testid="setup-test-browsers">
      <h4 id="setup-browsers-title" className="text-sm font-medium text-app-text">Test browsers</h4>
      <p className="text-sm text-app-muted">Create a link and open it in the browser you want to test with, on a computer or a phone. After that, that browser sees your active pop-ups on the site. What you type into a form there is saved like any other answer.</p>
      {browsers.length > 0 && (
        <ul className="divide-y divide-app-border rounded-md border border-app-border">
          {browsers.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
              <span className="text-app-text">{b.label ?? 'Test browser'} <span className="text-xs text-app-muted">added {formatTime(b.createdAt)}</span></span>
              <Button onClick={() => remove.mutate(b.id)} disabled={remove.isPending}>Remove{' '}<span className="sr-only">{b.label ?? 'test browser'}</span></Button>
            </li>
          ))}
        </ul>
      )}
      {link && (
        <div className="space-y-1">
          <CopyBlock label="Test browser link" value={link} testId="setup-browser-link" />
          <p className="text-xs text-app-muted"><strong>Copy it now:</strong> it is shown only once. The site code from step 2 must be on the site. Any browser that opens this link becomes a test browser, so share it only with people who test.</p>
        </div>
      )}
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <Field label="Name" hint="Optional">
          <TextInput value={name} onChange={setName} placeholder="My phone" testId="setup-browser-name" />
        </Field>
        <Button type="submit" disabled={add.isPending} testId="setup-browser-add">{add.isPending ? 'Creating…' : 'Create a link'}</Button>
      </form>
      <SetupError error={add.error ?? remove.error ?? list.error} />
    </section>
  );
}

function LiveStep({ site, verified }: { site: WebsiteSetupDetail; verified: boolean }): JSX.Element {
  const qc = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const live = site.mode === 'live';
  const ready = site.status === 'active' && verified;
  const change = useMutation({
    mutationFn: () => setWebsiteMode(site.id, live ? 'test' : 'live'),
    onSuccess: async () => { setConfirming(false); await qc.invalidateQueries({ queryKey: ['engage', 'website'] }); },
  });
  return (
    <Card title="4. Test, then go live" actions={<StepState done={live && ready}>{live ? (ready ? 'Live' : 'Paused until verified') : 'Test mode'}</StepState>}>
      <div className="space-y-3" data-testid="setup-mode">
        <p className="text-sm text-app-text">
          {live ? 'Every visitor of this site can see the pop-ups you activate, and push campaigns go out to subscribers.'
            : 'In test mode only your test browsers see the pop-ups you activate or can subscribe to push. Other visitors do not see them, and push campaigns wait.'}
        </p>
        {!live && !ready && <p className="text-sm text-app-muted">Finish steps 1 and 3 to go live.</p>}
        <SetupError error={change.error} />
        {confirming ? (live ? (
          <Confirm text="Pop-ups disappear for visitors and show only in your test browsers. Push campaigns wait, and messages more than 24 hours overdue when you go live again are not sent." action="Back to test mode" testId="setup-test-confirm"
            onConfirm={() => change.mutate()} onCancel={() => setConfirming(false)} pending={change.isPending} />
        ) : (
          <Confirm kind="primary" text={`Every visitor of ${site.origin} will see the pop-ups that are active now and any you activate later. Push campaigns that are waiting start to go out.`} action="Go live" testId="setup-live-confirm"
            onConfirm={() => change.mutate()} onCancel={() => setConfirming(false)} pending={change.isPending} />
        )) : (
          <Button kind={live ? 'secondary' : 'primary'} disabled={change.isPending || (!live && !ready)} testId={live ? 'setup-go-test' : 'setup-go-live'} onClick={() => setConfirming(true)}>
            {live ? 'Back to test mode' : 'Go live'}
          </Button>
        )}
        {!live && <TestBrowsers site={site} />}
      </div>
    </Card>
  );
}

export function WebsiteSetup({ id }: { id: string }): JSX.Element {
  const now = useNow();
  const q = useQuery({ queryKey: ['engage', 'website', 'setup', id], queryFn: () => getWebsiteSetup(id) });
  if (q.isPending) return <p className="mt-4 text-sm text-app-muted" aria-busy="true">Loading setup…</p>;
  if (!q.data) {
    return (
      <div className="mt-4 space-y-2">
        <ErrorLine error={q.error} />
        <Button onClick={() => void q.refetch()}>Try again</Button>
      </div>
    );
  }
  const verified = isAfter(q.data.verificationExpiresAt, now);
  return (
    <div data-testid="website-setup" className="max-w-3xl">
      <OwnershipStep site={q.data} verified={verified} now={now} />
      <SiteCodeStep site={q.data} />
      <SwitchStep site={q.data} verified={verified} />
      <LiveStep key={q.data.mode} site={q.data} verified={verified} />
      <WebsiteLook key={q.data.id} id={q.data.id} />
    </div>
  );
}
