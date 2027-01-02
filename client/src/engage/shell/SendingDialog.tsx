import { useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { problemsOf, setSendEnabled, type ShopState } from '../settingsApi';
import { missingWords } from '../state/words';
import { RECORDS_KEY } from '../state/useRecords';
import { STATE_KEY } from '../state/useShopState';
import { plural } from '../people/words';
import { LwButton } from './parts';

/**
 * Stopping all emails, letting them go again, and turning them on for the first time (LW-06). It says what really happens: what
 * waits, for how long, and what cannot be taken back. The server checks again before anything goes out.
 */
export type SendingChange = 'stop' | 'let-go' | 'turn-on';

const both = (a: string, b: string | false): string => (b ? `${a} and ${b}` : a);
/** "12 emails and 3 other messages wait": what leaves in the next minutes. */
function waitingLine(s: ShopState): string | null {
  const { email, other } = s.waiting;
  const many = (n: number, one: string, more: string): string => (n > 10_000 ? `More than 10,000 ${more}` : plural(n, one, more));
  const parts = [email > 0 && many(email, 'email', 'emails'), other > 0 && many(other, 'other message', 'other messages')].filter(Boolean) as string[];
  return parts.length ? `${both(parts[0]!, parts[1] ?? false)} that ${email + other === 1 ? 'waits goes' : 'wait go'} out now.` : null;
}

function words(what: SendingChange, s: ShopState): { title: string; points: string[]; yes: string; busy: string; no: string } {
  if (what === 'stop') {
    return {
      title: 'Stop all emails?',
      points: [
        `Campaigns, reminders and welcome emails wait. ${s.whatsapp ? 'WhatsApp messages and the notifications of your website wait too.' : 'The notifications of your website wait too.'}`,
        'Your pop-ups stay, and people can still sign up.',
        'What waits longer than a day is not sent any more, so nobody gets an old email.',
        'Emails that have already left cannot be taken back.',
      ],
      yes: 'Stop all emails', busy: 'Stopping…', no: 'Keep them going',
    };
  }
  const waiting = waitingLine(s);
  return {
    title: what === 'turn-on' ? 'Turn emails on?' : 'Let emails go out again?',
    points: [
      ...(waiting ? [waiting] : []),
      ...(what === 'let-go' ? ['Campaigns and automatic messages go out again.', 'What waited longer than a day is not sent any more.'] : ['From now on your campaigns and automatic messages go out.', 'Only people who said yes get campaigns.', 'You can stop everything again at any time.']),
    ],
    yes: what === 'turn-on' ? 'Turn emails on' : 'Let them go out', busy: 'One moment…', no: what === 'turn-on' ? 'Not yet' : 'Keep them stopped',
  };
}

export function SendingDialog({ change, state, onClose, onChanged }: { change: SendingChange | null; state: ShopState; onClose: () => void; onChanged: () => void }): JSX.Element {
  /** After a change the sentence above has the answer, so the focus goes there. Otherwise back to the button. */
  const changed = useRef(false);
  const from = useRef<SendingChange | null>(null);
  if (change) from.current = change;
  const goBack = (e: Event): void => {
    e.preventDefault();
    const to = changed.current ? '#state-title' : from.current === 'stop' ? '[data-testid="stop-emails"]' : '[data-testid="state-action"]';
    document.querySelector<HTMLElement>(to)?.focus({ preventScroll: !changed.current });
    changed.current = false;
  };
  return (
    <Dialog.Root open={change !== null} onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="lw-shade" />
        <Dialog.Content className="lw-dialog" aria-describedby={undefined} onCloseAutoFocus={goBack} data-testid="sending-dialog">
          {change && <Ask key={change} what={change} s={state} onClose={onClose} onDone={() => { changed.current = true; onChanged(); }} />}
          <Dialog.Close className="lw-dialog-close" aria-label="Close"><X size={20} aria-hidden /></Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Ask({ what, s, onClose, onDone }: { what: SendingChange; s: ShopState; onClose: () => void; onDone: () => void }): JSX.Element {
  const qc = useQueryClient();
  // The numbers of the moment it was opened: they do not change while somebody reads.
  const [{ title, points, yes, busy, no }] = useState(() => words(what, s));
  const save = useMutation({
    mutationFn: () => setSendEnabled(what !== 'stop'),
    onSuccess: async (settings) => {
      qc.setQueryData(['engage', 'settings'], settings);
      await qc.invalidateQueries({ queryKey: STATE_KEY });
      void qc.invalidateQueries({ queryKey: ['engage', 'campaigns'] });
      void qc.invalidateQueries({ queryKey: RECORDS_KEY });
      onDone();
    },
  });
  const refused = problemsOf(save.error);
  return (
    <>
      <Dialog.Title>{title}</Dialog.Title>
      <ul className="lw-what">{points.map((p) => <li key={p}>{p}</li>)}</ul>
      {what === 'stop' && <p className="lw-hint">You can let them go again at any time.</p>}
      {save.isError && (
        <div role="alert" className="lw-problem" data-testid="sending-problem">
          {refused.length ? (
            <><p>Emails cannot go out yet. This is missing:</p><ul>{missingWords({ missing: refused, sendMode: s.sendMode }).map((m) => <li key={m}>{m}</li>)}</ul></>
          ) : what === 'stop' ? 'That did not work, so emails still go out. Try again.' : 'That did not work, so no email goes out. Try again.'}
        </div>
      )}
      <div className="lw-side-do lw-side-row">
        <LwButton kind="main" className={what === 'stop' ? 'lw-btn-delete' : ''} onClick={() => save.mutate()} disabled={save.isPending} testId="sending-yes">{save.isPending ? busy : yes}</LwButton>
        <LwButton onClick={onClose} disabled={save.isPending} testId="sending-no">{no}</LwButton>
      </div>
    </>
  );
}
