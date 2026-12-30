import { useMemo } from 'react';
import type { PopupDesignDocument } from '../../../../sdk/src/popupSchema.js';
import type { PopupFormat } from '../websiteApi';
import { checkDesign } from './designCheck';

/** What the design check found (PX-15). Advice only: nothing here stops a person from saving or publishing. */
export function DesignAdvice({ document, format, onSelect }: {
  document: PopupDesignDocument; format: PopupFormat;
  /** In the editor: a press on an advice selects the component it is about. */
  onSelect?: (nodeId: string) => void;
}): JSX.Element {
  const found = useMemo(() => checkDesign(document, format), [document, format]);
  if (found.length === 0) {
    return <p className="text-xs text-app-muted" data-testid="design-check-ok">Design check: nothing to improve. We looked at colors, the length of the words, the button and the way to close it.</p>;
  }
  return (
    <div className="space-y-1 rounded-md border border-amber-500/40 bg-amber-500/5 p-3 text-sm text-app-text" data-testid="design-check">
      <p className="font-medium">{found.length === 1 ? 'One thing to look at' : `${found.length} things to look at`}</p>
      <ul className="space-y-1.5">
        {found.map((a) => (
          <li key={`${a.id}-${a.nodeId}`} data-testid={`design-check-${a.id}`}>
            {onSelect ? <button type="button" onClick={() => onSelect(a.nodeId)} className="text-left font-medium underline underline-offset-2">{a.title}</button> : <span className="font-medium">{a.title}</span>}
            <span className="text-app-muted">. {a.text}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-app-muted">This is advice. You can publish the pop-up as it is.</p>
    </div>
  );
}
