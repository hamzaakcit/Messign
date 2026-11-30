import { useState } from 'react';
import { EXAMPLE_KEY, OPERATIONS, PLACEHOLDER_HOST, type Operation } from './examples';

/**
 * Request explorer: three verified operations, one at a time. The visitor picks an operation, and the purpose, the request,
 * the responses and the notes change together. Nothing is sent to a server: the example is text on the page.
 *
 * Question it answers: what does each operation take, and what does it return?
 * Default: Profile. The buttons form a plain button group (aria-pressed), not a tab list.
 *
 * Copy copies the visible request only. Where the clipboard is unavailable or refuses, the visitor is told and asked to select
 * the text instead.
 */

type CopyState = 'idle' | 'copied' | 'failed' | 'unavailable';

const COPY_MESSAGE: Record<Exclude<CopyState, 'idle'>, string> = {
  copied: 'Copied the request example.',
  failed: 'Copying did not work in this browser. Select the text to copy it.',
  unavailable: 'Copying is not available in this browser. Select the text to copy it.',
};

export function requestText(operation: Operation): string {
  return [
    `${operation.method} ${PLACEHOLDER_HOST}${operation.path}`,
    `x-api-key: ${EXAMPLE_KEY}`,
    'Content-Type: application/json',
    '',
    operation.request,
  ].join('\n');
}

export function RequestExplorer(): JSX.Element {
  const [selectedId, setSelectedId] = useState<Operation['id']>('profile');
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const operation = OPERATIONS.find((item) => item.id === selectedId) ?? OPERATIONS[0]!;

  const select = (id: Operation['id']): void => {
    setSelectedId(id);
    setCopyState('idle');
  };

  const copy = async (): Promise<void> => {
    const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
    if (!clipboard || typeof clipboard.writeText !== 'function') {
      setCopyState('unavailable');
      return;
    }
    try {
      await clipboard.writeText(requestText(operation));
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };

  return (
    <div className="dev-explorer">
      <p className="dev-label">Illustrative examples · nothing here calls the API</p>
      <div role="group" aria-label="Operation" className="dev-explorer__choices">
        {OPERATIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="dev-explorer__choice"
            aria-pressed={item.id === selectedId}
            onClick={() => select(item.id)}
          >
            {item.button}
          </button>
        ))}
      </div>

      <div key={operation.id} className="dev-explorer__panel" data-operation={operation.id}>
        <h3 className="dev-explorer__title">{operation.button}</h3>
        <p className="dev-explorer__purpose">{operation.purpose}</p>

        <p className="dev-endpoint">
          <span className="dev-endpoint__method">{operation.method}</span>
          <code className="dev-endpoint__url" tabIndex={0} role="region" aria-label={`${operation.method} address`}>
            {PLACEHOLDER_HOST}
            {operation.path}
          </code>
        </p>

        <div className="dev-block">
          <div className="dev-block__head">
            <p className="dev-block__title">Request</p>
            <button type="button" className="dev-copy-button" onClick={copy}>
              Copy request
            </button>
          </div>
          <pre className="dev-code" tabIndex={0} role="region" aria-label="Request example">
            <code>
              {`${operation.method} ${operation.path}\nx-api-key: ${EXAMPLE_KEY}\nContent-Type: application/json\n\n${operation.request}`}
            </code>
          </pre>
          <p className="dev-copy-status" role="status" aria-live="polite">
            {copyState === 'idle' ? '' : COPY_MESSAGE[copyState]}
          </p>
        </div>

        <p className="dev-note">
          Placeholder host for illustration; the API origin is not published here. Scope needed: <code>{operation.scope}</code>.
        </p>

        <div className="dev-block">
          <p className="dev-block__title">Responses</p>
          {operation.responses.map((response) => (
            <div key={`${response.status}-${response.label}`} className="dev-response">
              <p className="dev-response__head">
                <span className="dev-status" data-class={Math.floor(response.status / 100)}>
                  {response.status}
                </span>
                <span>{response.label}</span>
              </p>
              <pre className="dev-code dev-code--response" tabIndex={0} role="region" aria-label={`Response ${response.status}: ${response.label}`}>
                <code>{response.body}</code>
              </pre>
            </div>
          ))}
        </div>

        <div className="dev-block">
          <p className="dev-block__title">What to know</p>
          <ul className="dev-notes">
            {operation.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
