import { useState } from 'react';
import { Bell, ChevronDown, Globe } from 'lucide-react';

/**
 * How a notification looks on each kind of device (PX-06, ADR-045). The device draws it, not the website, so this shows
 * what is left out there and roughly how much text fits. It does not promise the exact look.
 */

export type PushDevice = 'mac' | 'windows' | 'android' | 'iphone';
export interface PushLook { title: string; body: string; iconUrl: string; imageUrl: string; buttons: string[] }

const DEVICES: Array<{ id: PushDevice; label: string; note: string }> = [
  { id: 'mac', label: 'Mac', note: 'A Mac leaves out the picture. In Chrome the buttons are in a menu on the notification; Safari shows neither the buttons nor the icon.' },
  { id: 'windows', label: 'Windows', note: 'Chrome and Edge show everything. Firefox leaves out the picture.' },
  { id: 'android', label: 'Android', note: 'The picture and the buttons appear when the notification is opened up. Closed, it is only the first lines.' },
  { id: 'iphone', label: 'iPhone', note: 'An iPhone shows only the text, with the icon the website has on the Home Screen. It gets notifications only when the website was added there.' },
];

function Icon({ url, size, round = 6 }: { url: string; size: number; round?: number }): JSX.Element {
  const box = { width: size, height: size, borderRadius: round };
  return url
    ? <img src={url} alt="" className="shrink-0 object-cover" style={box} />
    : <span className="flex shrink-0 items-center justify-center bg-neutral-300 text-neutral-600" style={box}><Bell style={{ width: size * 0.55 }} aria-hidden="true" /></span>;
}

const Browser = ({ size }: { size: number }): JSX.Element => <Globe className="shrink-0 text-blue-600" style={{ width: size, height: size }} aria-hidden="true" />;

function Drawing({ device, look, site }: { device: PushDevice; look: PushLook; site: string }): JSX.Element {
  const title = look.title || 'Notification title';
  const buttons = look.buttons.filter(Boolean);
  if (device === 'windows') {
    return (
      <div className="w-full max-w-[22rem] overflow-hidden rounded-lg bg-[#2b2b2b] text-white shadow-lg">
        {look.imageUrl && <img src={look.imageUrl} alt="" className="aspect-[2/1] w-full object-cover" />}
        <div className="p-3">
          <p className="flex items-center gap-1.5 text-[11px] text-neutral-300"><Browser size={12} /> Google Chrome</p>
          <div className="mt-2 flex items-start gap-3">
            <Icon url={look.iconUrl} size={44} />
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 break-words text-sm font-semibold">{title}</p>
              {look.body && <p className="line-clamp-4 break-words text-sm text-neutral-300">{look.body}</p>}
              <p className="mt-0.5 truncate text-xs text-neutral-400">{site}</p>
            </div>
          </div>
          {buttons.length > 0 && (
            <div className="mt-3 flex gap-2">
              {buttons.map((b, i) => <span key={i} className="min-w-0 flex-1 truncate rounded bg-[#454545] px-2 py-1.5 text-center text-sm">{b}</span>)}
            </div>
          )}
        </div>
      </div>
    );
  }
  if (device === 'android') {
    return (
      <div className="w-full max-w-[21rem] rounded-3xl bg-[#f3f3f8] p-4 text-neutral-900 shadow-lg">
        <p className="flex items-center gap-1.5 text-[11px] text-neutral-600"><Browser size={13} /> <span className="truncate">Chrome · {site} · now</span></p>
        <div className="mt-1.5 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{title}</p>
            {look.body && <p className="line-clamp-4 break-words text-sm text-neutral-700">{look.body}</p>}
          </div>
          <Icon url={look.iconUrl} size={36} round={8} />
        </div>
        {look.imageUrl && <img src={look.imageUrl} alt="" className="mt-2.5 aspect-[2/1] w-full rounded-xl object-cover" />}
        {buttons.length > 0 && (
          <div className="mt-3 flex gap-5">
            {buttons.map((b, i) => <span key={i} className="truncate text-sm font-semibold text-blue-700">{b}</span>)}
          </div>
        )}
      </div>
    );
  }
  if (device === 'iphone') {
    return (
      <div className="w-full max-w-[21rem] rounded-3xl bg-white/90 p-3 text-neutral-900 shadow-lg">
        <div className="flex items-center gap-3">
          <Icon url={look.iconUrl} size={38} round={9} />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <p className="line-clamp-2 break-words text-[15px] font-semibold leading-snug">{title}</p>
              <span className="shrink-0 text-xs text-neutral-500">now</span>
            </div>
            {look.body && <p className="line-clamp-4 break-words text-[15px] leading-snug">{look.body}</p>}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="w-full max-w-[22rem] rounded-2xl bg-white/90 p-3 text-neutral-900 shadow-lg">
      <div className="flex items-center gap-3">
        <Browser size={34} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold leading-tight">{title}</p>
          <p className="truncate text-[13px] leading-tight">{site}</p>
          {look.body && <p className="line-clamp-2 break-words text-[13px] leading-tight">{look.body}</p>}
        </div>
        {look.iconUrl && <Icon url={look.iconUrl} size={34} />}
      </div>
      {buttons.length > 0 && (
        <div className="mt-2 flex justify-end">
          <span className="flex min-w-0 items-center gap-1 rounded-md bg-neutral-200 px-2 py-0.5 text-xs"><span className="truncate">{buttons.join(', ')}</span> <ChevronDown className="h-3 w-3 shrink-0" aria-hidden="true" /></span>
        </div>
      )}
    </div>
  );
}

/** `site`: the address the browser prints on the notification. */
export function PushPreview({ look, site }: { look: PushLook; site: string }): JSX.Element {
  const [device, setDevice] = useState<PushDevice>('windows');
  return (
    <div className="space-y-2">
      <div role="group" aria-label="Preview on" className="flex flex-wrap gap-1.5">
        {DEVICES.map((d) => (
          <button
            key={d.id} type="button" aria-pressed={device === d.id} onClick={() => setDevice(d.id)} data-testid={`push-preview-${d.id}`}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium ${device === d.id ? 'border-blue-600 text-app-text' : 'border-app-border text-app-muted'}`}
          >
            {d.label}
          </button>
        ))}
      </div>
      <div className="flex min-h-[9rem] items-center justify-center rounded-lg bg-gradient-to-br from-slate-400 to-indigo-300 p-4" data-testid="push-preview">
        <Drawing device={device} look={look} site={site} />
      </div>
      <p className="text-xs text-app-muted" data-testid="push-preview-note">{DEVICES.find((d) => d.id === device)!.note}</p>
    </div>
  );
}
