import { useState } from 'react';
import { CircleSlash, Clock } from 'lucide-react';

/**
 * The approval desk: an illustrative workflow card with example data.
 *
 * It shows only behaviour that the product verifies: a journey is prepared, activation waits for approval, a marketing
 * send receives a decision, and a held message carries its reason. It is ordinary text in the DOM, so a screen reader
 * and a text-only reader get the same content as a sighted visitor. The icons are decoration; the words carry the state.
 */
export function ApprovalDesk(): JSX.Element {
  return (
    <section className="ms-desk ms-desk-enter" aria-labelledby="approval-desk-title">
      <header className="ms-desk__bar">
        <p className="ms-desk__label">Illustrative workflow</p>
        <h2 id="approval-desk-title" className="ms-desk__title">
          Journey: Follow-up message
        </h2>
        <p className="ms-desk__status">
          <Clock className="h-4 w-4 shrink-0" aria-hidden />
          <span>Status: Approval required</span>
        </p>
      </header>

      <div className="ms-desk__section">
        <h3 className="ms-desk__heading">Customer</h3>
        <p className="ms-desk__value">Example customer</p>
        <p className="ms-desk__meta">
          Marketing consent: <strong>Not recorded</strong>
        </p>
      </div>

      <div className="ms-desk__section">
        <h3 className="ms-desk__heading">Message decision</h3>
        <p className="ms-decision" data-state="held">
          <CircleSlash className="h-4 w-4 shrink-0" aria-hidden />
          <span>Held</span>
        </p>
        <p className="ms-desk__reason">Reason: Marketing consent is required before this message can be created.</p>
      </div>

      <div className="ms-desk__section">
        <h3 className="ms-desk__heading">Decision trail</h3>
        <ol className="ms-trail" role="list">
          <li>Journey prepared</li>
          <li>Approval required</li>
          <li data-current="true">Message held</li>
        </ol>
      </div>
    </section>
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
    <div className="overflow-hidden rounded-[20px] border border-[#d5deea] bg-[#101828]">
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
