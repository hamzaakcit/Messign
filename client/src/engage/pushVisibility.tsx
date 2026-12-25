import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getTestPushProgress, type WebsiteInstallation } from './websiteApi';
import { Button } from './ui';

/**
 * PX-02 (ADR-040): "accepted" by the push service is not "seen". After a test this follows what the browser reports, asks
 * whether the notification was visible, and explains what hides it. No browser can tell a website that the computer or
 * phone kept a notification off the screen, so that question is the only way to know.
 */

type Device = 'mac' | 'windows' | 'android' | 'iphone';
const DEVICES: Array<{ id: Device; label: string }> = [
  { id: 'mac', label: 'Mac' }, { id: 'windows', label: 'Windows' }, { id: 'android', label: 'Android' }, { id: 'iphone', label: 'iPhone or iPad' },
];

const STEPS: Record<Device, string[]> = {
  mac: [
    'Open System Settings, then Notifications.',
    'Choose the browser, for example Google Chrome. Turn on "Allow notifications" and choose a style that shows on the screen. If the browser is listed twice, do both.',
    'Turn off Focus (Do Not Disturb), or allow the browser in it.',
    'Click the clock at the top right: hidden notifications are often waiting there.',
  ],
  windows: [
    'Open Settings, then System, then Notifications.',
    'Turn on notifications, and turn them on for the browser in the list below.',
    'Turn off "Do not disturb" and any focus session.',
    'Click the clock at the bottom right: hidden notifications are often waiting there.',
  ],
  android: [
    'Open Settings, then Apps, then the browser, then Notifications, and allow them.',
    "Look for this website in the browser's own list of site notifications, and allow it there too.",
    'Turn off Do Not Disturb, and battery saving for the browser.',
  ],
  iphone: [
    'An iPhone or iPad shows website notifications only when the site was added to the Home Screen and opened from there.',
    'Open Settings, then Notifications, then the name of that website, and allow notifications.',
    'Turn off Focus (Do Not Disturb).',
  ],
};

function thisDevice(): Device {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  if (/iPhone|iPad/.test(ua)) return 'iphone';
  if (/Android/.test(ua)) return 'android';
  if (/Windows/.test(ua)) return 'windows';
  return 'mac';
}

export function PushVisibilityHelp(): JSX.Element {
  const [device, setDevice] = useState<Device>(thisDevice);
  return (
    <div className="space-y-2" data-testid="push-help">
      <p className="text-sm text-app-text">Usually the device hides notifications from the browser. On the device that should show it:</p>
      <div role="group" aria-label="Device" className="flex flex-wrap gap-1.5">
        {DEVICES.map((d) => (
          <button
            key={d.id} type="button" aria-pressed={device === d.id} onClick={() => setDevice(d.id)} data-testid={`push-help-${d.id}`}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium ${device === d.id ? 'border-app-text text-app-text' : 'border-app-border text-app-muted'}`}
          >
            {d.label}
          </button>
        ))}
      </div>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-app-text">
        {STEPS[device].map((step) => <li key={step}>{step}</li>)}
      </ol>
    </div>
  );
}

const ASK_ANYWAY_MS = 15_000;
const STOP_ASKING_SERVER_MS = 120_000;

/** Mounted once per test (`key={testId}`), so its clock starts with the test. */
export function TestFollowUp({ installation, testId }: { installation: WebsiteInstallation; testId: string | null }): JSX.Element {
  const [seen, setSeen] = useState<boolean | null>(null);
  const [waited, setWaited] = useState(false);
  const [stopped, setStopped] = useState(false);
  useEffect(() => {
    const ask = setTimeout(() => setWaited(true), ASK_ANYWAY_MS);
    const stop = setTimeout(() => setStopped(true), STOP_ASKING_SERVER_MS);
    return () => { clearTimeout(ask); clearTimeout(stop); };
  }, []);
  const q = useQuery({
    queryKey: ['engage', 'website', 'push-test', installation.id, testId],
    queryFn: () => getTestPushProgress(installation.id, testId!),
    enabled: testId !== null,
    refetchInterval: (query) => (stopped || query.state.data?.clickedAt || query.state.data?.closedAt ? false : 2000),
  });
  const received = Boolean(q.data?.receivedAt);
  // A close is no proof: clearing the list of hidden notifications closes them too.
  const visible = seen === true || Boolean(q.data?.clickedAt);
  const status = visible ? 'It works: the notification was visible on that device.'
    : received ? 'The browser received it and was told to show it.'
    : testId === null ? 'Sent. This server cannot follow what the browser does with it.'
    : waited ? 'Sent, but the browser has not confirmed it yet.'
    : 'Sent. Waiting for the browser…';
  const ask = !visible && seen === null && (received || waited || testId === null);

  return (
    <div className="space-y-2" data-testid="push-test-follow">
      <p role="status" className={`text-sm ${visible ? 'text-emerald-700' : 'text-app-text'}`} data-testid="push-test-result">{status}</p>
      {ask && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-app-text">Did you see it?</span>
          <Button onClick={() => setSeen(true)} testId="push-seen-yes">Yes</Button>
          <Button onClick={() => setSeen(false)} testId="push-seen-no">No</Button>
        </div>
      )}
      {seen === false && !visible && (
        <div className="space-y-3 rounded-md border border-amber-500/40 bg-amber-500/5 p-3">
          {!received && testId !== null && (
            <div className="space-y-1 text-sm text-app-text" data-testid="push-help-unconfirmed">
              <p>The browser has not said that it received the notification. First check that:</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>the browser is running and online;</li>
                <li>you chose the right browser above, and it still allows notifications from {installation.origin};</li>
                <li>
                  the site has the current notification file. Older files show notifications but do not report back.{' '}
                  <a href="/sdk/v1/push-sw.js" download="messign-push-sw.js" className="font-medium underline">Download it</a> and replace{' '}
                  <code className="break-all text-xs">{installation.origin}/messign-push-sw.js</code>.
                </li>
              </ul>
            </div>
          )}
          <PushVisibilityHelp />
          <p className="text-sm text-app-muted">Then send the test again.</p>
        </div>
      )}
    </div>
  );
}
