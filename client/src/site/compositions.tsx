import { useState } from 'react';
import { useCatalog } from './i18n/LocaleContext';

/** Request samples are code: they are shown as they are and are not translated. Labels come from the catalog. */
const CODE_TABS = [
  {
    id: 'http' as const,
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
    id: 'track' as const,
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
  const catalog = useCatalog();
  const copy = catalog.home.codeStage;
  const [current, setCurrent] = useState<(typeof CODE_TABS)[number]['id']>('http');
  const tab = CODE_TABS.find((item) => item.id === current) ?? CODE_TABS[0];

  return (
    <div className="overflow-hidden rounded-[20px] border border-[#d5deea] bg-[#101828]">
      <div className="flex flex-wrap gap-1 border-b border-[#2a3a5c] px-3 py-3" role="tablist" aria-label={copy.tablist}>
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
              {copy.tabs[item.id]}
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
