import { useState } from 'react';
import { format } from '../i18n/format';
import { useCatalog } from '../i18n/LocaleContext';
import { renderRich } from '../i18n/rich';
import { EXAMPLE_KEY, OPERATIONS, PLACEHOLDER_HOST, type Operation } from './examples';

/**
 * Request explorer: three verified operations, one at a time. The visitor picks an operation, and the purpose, the request,
 * the responses and the notes change together. Nothing is sent to a server: the example is text on the page.
 *
 * Question it answers: what does each operation take, and what does it return?
 * Default: Profile. The buttons form a plain button group (aria-pressed), not a tab list.
 *
 * Copy copies the visible request only. Where the clipboard is unavailable or refuses, the visitor is told and asked to select
 * the text instead. The copied text is code, so it is the same in every locale.
 */

type CopyState = 'idle' | 'copied' | 'failed' | 'unavailable';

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
  const copy = useCatalog().developers.explorer;
  const [selectedId, setSelectedId] = useState<Operation['id']>('profile');
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const operation = OPERATIONS.find((item) => item.id === selectedId) ?? OPERATIONS[0]!;
  const text = copy.operations[operation.id];

  const select = (id: Operation['id']): void => {
    setSelectedId(id);
    setCopyState('idle');
  };

  const copyRequest = async (): Promise<void> => {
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

  const statusText =
    copyState === 'idle'
      ? ''
      : copyState === 'copied'
        ? copy.copyStatus.copied
        : copyState === 'failed'
          ? copy.copyStatus.failed
          : copy.copyStatus.unavailable;

  return (
    <div className="dev-explorer">
      <p className="dev-label">{copy.label}</p>
      <div role="group" aria-label={copy.group} className="dev-explorer__choices">
        {OPERATIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="dev-explorer__choice"
            aria-pressed={item.id === selectedId}
            onClick={() => select(item.id)}
          >
            {copy.operations[item.id].button}
          </button>
        ))}
      </div>

      <div key={operation.id} className="dev-explorer__panel" data-operation={operation.id}>
        <h3 className="dev-explorer__title">{text.button}</h3>
        <p className="dev-explorer__purpose">{text.purpose}</p>

        <p className="dev-endpoint">
          <span className="dev-endpoint__method">{operation.method}</span>
          <code className="dev-endpoint__url" tabIndex={0} role="region" aria-label={format(copy.endpoint, { method: operation.method })}>
            {PLACEHOLDER_HOST}
            {operation.path}
          </code>
        </p>

        <div className="dev-block">
          <div className="dev-block__head">
            <p className="dev-block__title">{copy.requestTitle}</p>
            <button type="button" className="dev-copy-button" onClick={copyRequest}>
              {copy.copy}
            </button>
          </div>
          <pre className="dev-code" tabIndex={0} role="region" aria-label={copy.requestRegion}>
            <code>
              {`${operation.method} ${operation.path}\nx-api-key: ${EXAMPLE_KEY}\nContent-Type: application/json\n\n${operation.request}`}
            </code>
          </pre>
          <p className="dev-copy-status" role="status" aria-live="polite">
            {statusText}
          </p>
        </div>

        <p className="dev-note">{renderRich(copy.scopeNote, { scope: operation.scope })}</p>

        <div className="dev-block">
          <p className="dev-block__title">{copy.responsesTitle}</p>
          {operation.responses.map((response, index) => {
            const label = text.responses[index];
            if (label === undefined) throw new Error(`No response label for ${operation.id} #${index}.`);
            return (
              <div key={`${response.status}-${index}`} className="dev-response">
                <p className="dev-response__head">
                  <span className="dev-status" data-class={Math.floor(response.status / 100)}>
                    {response.status}
                  </span>
                  <span>{label}</span>
                </p>
                <pre
                  className="dev-code dev-code--response"
                  tabIndex={0}
                  role="region"
                  aria-label={format(copy.responseRegion, { status: response.status, label })}
                >
                  <code>{response.body}</code>
                </pre>
              </div>
            );
          })}
        </div>

        <div className="dev-block">
          <p className="dev-block__title">{copy.notesTitle}</p>
          <ul className="dev-notes">
            {text.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
