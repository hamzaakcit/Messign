import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import { setAlerts, type ShopPerson } from '../settingsApi';
import { PEOPLE_KEY, RECORDS_KEY, usePeople } from '../state/useRecords';
import { Face } from './personParts';
import { LwButton } from './parts';
import { Frame, Rule, type FormProps, type RowProps } from './RuleRow';

/**
 * Who works in the shop, as rows of Settings (LW-09): everybody sees them. An admin chooses who gets an email when something
 * breaks; anybody may choose for themselves, so that nobody gets emails they cannot stop.
 */
const ROLE: Record<ShopPerson['role'], string> = { admin: 'Admin. Can send, and change everything', member: 'Member. Prepares things, an admin sends them' };
const hears = (p: ShopPerson): boolean => p.alerts && p.canSignIn;
const nameOf = (p: ShopPerson): string => p.name ?? p.email;

export function PeopleRows({ isAdmin, ...row }: Omit<RowProps, 's'>): JSX.Element {
  const query = usePeople();
  const view = query.data;
  if (!view) {
    return query.isError
      ? <li><div className="lw-set lw-set-plain"><span><b>I could not look just now</b><small>Everybody can still work here.</small></span><LwButton onClick={() => void query.refetch()} testId="people-again">Try again</LwButton></div></li>
      : <li className="lw-people-wait" aria-hidden />;
  }
  const nobody = !view.people.some(hears);
  return (
    <>
      {view.people.map((p) => (
        <Rule<ShopPerson> key={p.id} {...row} isAdmin={p.canSignIn && (isAdmin || p.you)} id={`person-${p.id}`} s={p} mark={<Face id={p.id} name={nameOf(p)} />}
          title={`${nameOf(p)}${p.you ? ' (you)' : ''}`} form={PersonForm}
          text={`${ROLE[p.role]}${!p.canSignIn ? '. Cannot sign in' : hears(p) ? '. Gets an email when something breaks' : ''}`} />
      ))}
      <li className="lw-set-words">
        {nobody && <p className="lw-nobody-hears" data-testid="nobody-hears"><AlertCircle size={18} aria-hidden />Nobody gets a message when something breaks. Choose at least one person.</p>}
        {!view.canWrite && <p className="lw-hint" data-testid="no-mail-yet">These emails are not switched on yet. Until then I tell you here, in Settings.</p>}
        {isAdmin && <p className="lw-hint">To add or remove somebody, write to your Messign contact.</p>}
      </li>
    </>
  );
}

function PersonForm({ s: person, done, cancel }: FormProps<ShopPerson>): JSX.Element {
  const qc = useQueryClient();
  const [on, setOn] = useState(person.alerts);
  const save = useMutation({
    mutationFn: (wants: boolean) => setAlerts(person.id, wants),
    onSuccess: (view) => {
      qc.setQueryData(PEOPLE_KEY, view);
      void qc.invalidateQueries({ queryKey: RECORDS_KEY });
      done(`${person.you ? 'You get' : `${nameOf(person)} gets`} ${on ? 'an email when something breaks' : 'no emails when something breaks'}.`);
    },
  });
  return (
    <Frame save="Save" failed={save.isError} busy={save.isPending} cancel={cancel} onSubmit={() => save.mutate(on)}>
      <label className="lw-tick lw-rule-tick">
        <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} data-testid="alerts-on" />
        <span><b>Write to {person.you ? 'me' : 'them'} when something breaks</b><small>For example when a record is missing, or when four fifths of the monthly limit are used.</small></span>
      </label>
      <p className="lw-hint lw-rule-address">The email goes to {person.email}. Once when it breaks, and once more if it is still broken after three days.</p>
    </Frame>
  );
}
