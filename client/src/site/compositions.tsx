import { useState } from 'react';
import { SiteMark } from './ui';

/**
 * Hero composition: one customer, one consent record, one approved journey, and the send decision.
 * It is an illustration with example data. It is labelled as a sample and shows no metrics.
 *
 * Contrast: every text colour here is a solid colour that passes 4.5:1 on its navy background (measured in
 * docs/public-site, Session 3). Hierarchy comes from weight, size and surface, not from fading the text.
 */
export function HeroStage(): JSX.Element {
  return (
    <div className="ms-rise" style={{ animationDelay: '80ms' }}>
      <div className="overflow-hidden rounded-[28px] border border-[#d5deea] bg-[#0c1733] text-white shadow-[0_24px_60px_rgba(16,24,40,0.16)]">
        <div className="flex items-center justify-between border-b border-[#2a3a5c] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <SiteMark size={30} />
            <div>
              <p className="text-[12px] font-medium tracking-wide text-white">Engage</p>
              <p className="text-[11px] text-[#a8b6cc]">Example workspace</p>
            </div>
          </div>
          <p className="rounded-full bg-[#1b2b4d] px-2.5 py-1 text-[11px] text-[#c9d3e3]">Sample layout</p>
        </div>
        <div className="grid gap-px bg-[#2a3a5c] sm:grid-cols-5">
          {[
            ['Customer', 'Example customer'],
            ['Email', 'One active address'],
            ['Consent', 'Recorded with its source'],
            ['Journey', 'Approved, then active'],
            ['Send decision', 'Allowed or held, with reason'],
          ].map(([label, value]) => (
            <div key={label} className="bg-[#0c1733] px-4 py-5 sm:py-6">
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#9fb0cc]">{label}</p>
              <p className="mt-2 text-[14px] leading-5 text-[#e6ecf5]">{value}</p>
            </div>
          ))}
        </div>
        <div className="grid gap-px border-t border-[#2a3a5c] bg-[#2a3a5c] md:grid-cols-[1.3fr_0.7fr]">
          <div className="bg-[#0c1733] px-5 py-5 sm:px-6">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#9fb0cc]">Marketing email</p>
            <p className="mt-2 text-[15px] text-[#e6ecf5]">The subject and body come from the template. The unsubscribe link is required.</p>
          </div>
          <div className="bg-[#132044] px-5 py-5 sm:px-6">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#9db7ff]">Send decision</p>
            <p className="mt-2 text-[14px] leading-5 text-[#c9d3e3]">
              Consent and suppression are checked before a marketing message is created.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

const CODE_TABS = [
  {
    id: 'http',
    label: 'Profile upsert',
    code: `POST /api/engage/v1/profiles:upsert
x-api-key: <your tenant key>
Content-Type: application/json

{
  "external_id": "customer-1001",
  "identifiers": { "email": "reader@example.com" },
  "skip_triggers": true
}`,
  },
  {
    id: 'track',
    label: 'Record events',
    code: `POST /api/engage/v1/events:track
x-api-key: <your tenant key>
Content-Type: application/json

{
  "events": [
    {
      "client_event_id": "order-88121",
      "external_id": "customer-1001",
      "name": "order_placed",
      "occurred_at": "2026-11-30T10:00:00Z"
    }
  ]
}`,
  },
] as const;

/**
 * Request examples for the developer page. Paths only: the API host is not published here, and no key is shown.
 * The tab state lives in the page. The examples match the request contract in server/src/engage/openapi.ts.
 */
export function CodeStage(): JSX.Element {
  const [current, setCurrent] = useState<(typeof CODE_TABS)[number]['id']>('http');
  const tab = CODE_TABS.find((item) => item.id === current) ?? CODE_TABS[0];

  return (
    <div className="overflow-hidden rounded-[28px] border border-[#d5deea] bg-[#101828]">
      <div className="flex flex-wrap gap-1 border-b border-[#2a3a5c] px-3 py-3" role="tablist" aria-label="Request examples">
        {CODE_TABS.map((item) => {
          const selected = item.id === current;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`code-tab-${item.id}`}
              aria-selected={selected}
              aria-controls="code-panel"
              onClick={() => setCurrent(item.id)}
              className={
                selected
                  ? 'rounded-full bg-white px-3 py-1.5 text-[13px] font-medium text-[#101828]'
                  : 'rounded-full px-3 py-1.5 text-[13px] text-[#c9d3e3] hover:text-white'
              }
            >
              {item.label}
            </button>
          );
        })}
      </div>
      <div id="code-panel" role="tabpanel" aria-labelledby={`code-tab-${tab.id}`}>
        <pre className="overflow-x-auto p-5 text-[13px] leading-6 text-[#d6e4ff] sm:p-6">
          <code>{tab.code}</code>
        </pre>
      </div>
    </div>
  );
}
