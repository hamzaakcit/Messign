import { useEffect, useState } from 'react';
import { SegmentedPropertyField, TogglePropertyField, UrlPropertyField } from './propertyControls';

/**
 * Button action editor (Phase 8D.3F / spec §14). The six action kinds below are the exact, exhaustive
 * `buttonAction` discriminated union from `server/src/engage/website/popupSchema.ts` — nothing here invents
 * an action the server/SDK renderer don't already support, and nothing is left out. `open_url` is the only
 * kind with its own fields (`url`, `newTab`); the editor must only ever write one of these six literal
 * shapes, never an arbitrary callback — there is no "custom JavaScript" option, by design (spec §14).
 */

export type ButtonAction =
  | { type: 'open_url'; url: string; newTab?: boolean }
  | { type: 'close' }
  | { type: 'next_step' }
  | { type: 'previous_step' }
  | { type: 'submit_form' }
  | { type: 'enable_push' };

const ACTION_OPTIONS = [
  { value: 'close', label: 'Close pop-up' },
  { value: 'open_url', label: 'Open a link' },
  { value: 'next_step', label: 'Next step' },
  { value: 'previous_step', label: 'Previous step' },
  { value: 'submit_form', label: 'Submit form' },
  { value: 'enable_push', label: 'Turn on notifications' },
] as const;

function isButtonAction(value: unknown): value is ButtonAction {
  if (!value || typeof value !== 'object') return false;
  const type = (value as { type?: unknown }).type;
  return typeof type === 'string' && ACTION_OPTIONS.some((o) => o.value === type);
}

export function ActionPropertyField({
  label, value, onCommit, testId,
}: {
  label: string; value: unknown; onCommit: (next: ButtonAction) => void; testId?: string;
}): JSX.Element {
  const action: ButtonAction = isButtonAction(value) ? value : { type: 'close' };
  const address = action.type === 'open_url' ? action.url : '';
  // "Open a link" without an address is not written into the design: the server would refuse it, and with it every save
  // of everything else (PX-19, B1). Until there is one, the button keeps doing what it did.
  const [choosingLink, setChoosingLink] = useState(false);
  useEffect(() => setChoosingLink(false), [action.type, address]);
  const linkOpen = choosingLink || action.type === 'open_url';
  function choose(type: ButtonAction['type']): void {
    setChoosingLink(type === 'open_url' && action.type !== 'open_url');
    if (type !== 'open_url' && type !== action.type) onCommit({ type });
  }
  return (
    <div className="space-y-2">
      <SegmentedPropertyField
        label={label}
        value={linkOpen ? 'open_url' : action.type}
        options={ACTION_OPTIONS.map(({ value: v, label: l }) => ({ value: v, label: l }))}
        onCommit={choose}
        testId={testId}
      />
      {linkOpen && (
        <>
          <UrlPropertyField
            label="URL"
            value={address}
            onCommit={(url) => onCommit(action.type === 'open_url' ? { ...action, url } : { type: 'open_url', url })}
            testId={testId ? `${testId}-url` : undefined}
          />
          {action.type === 'open_url' && address ? (
            <TogglePropertyField
              label="Open in a new tab"
              value={action.newTab === true}
              onCommit={(newTab) => onCommit({ ...action, newTab })}
              testId={testId ? `${testId}-new-tab` : undefined}
            />
          ) : (
            <p className="text-xs text-app-muted" data-testid={testId ? `${testId}-needs-address` : undefined}>
              Write the address to finish.{action.type === 'open_url' ? '' : ` Until then it stays “${ACTION_OPTIONS.find((o) => o.value === action.type)!.label}”.`}
            </p>
          )}
        </>
      )}
      {!linkOpen && action.type === 'submit_form' && (
        <p className="text-xs text-app-muted" data-testid={testId ? `${testId}-submit-form-notice` : undefined}>
          Sends the answers of the form this button is in. You find them in the campaign's Results.
        </p>
      )}
      {!linkOpen && action.type === 'enable_push' && (
        <p className="text-xs text-app-muted" data-testid={testId ? `${testId}-enable-push-notice` : undefined}>
          Asks the visitor's browser to allow notifications. The pop-up shows only to visitors who accepted website marketing in the consent bar, in a browser that can receive notifications and does not yet. On an iPhone or iPad it shows the steps to add your site to the Home Screen. Whoever closes the offer is left alone for some days: see the Push area. Your site also needs the notification file: see Website → Setup, step 2.
        </p>
      )}
    </div>
  );
}
