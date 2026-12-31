import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Pencil, Trash2, Users, X } from 'lucide-react';
import { deleteGroup, idOfGroup, listGroups, type Group, type Groups } from '../groups/groupsApi';
import { failure } from '../people/data';
import { count } from '../people/words';
import { GroupDialog } from './GroupDialog';
import { LwButton } from './parts';
import { hrefOf } from './places';
import { Face } from './personParts';
import './groups.css';

/** Groups of people (LW-05): the ones every shop has, the shop's own, and how many people each of them reaches. */

export const useGroups = (enabled: boolean): UseQueryResult<Groups> => useQuery({ queryKey: ['engage', 'groups', 'all'], queryFn: listGroups, enabled });
export const peopleIn = (ref: string): string => `${hrefOf('customers')}&group=${encodeURIComponent(ref)}`;

export function GroupsPage({ isAdmin, groups, making, setMaking, onWrite, onAddPeople }: {
  isAdmin: boolean; groups: UseQueryResult<Groups>; making: boolean; setMaking: (open: boolean) => void; onWrite: (segmentId: string) => void; onAddPeople: () => void;
}): JSX.Element {
  const qc = useQueryClient();
  const [changing, setChanging] = useState<Group | null>(null);
  const [deleting, setDeleting] = useState<Group | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const write = useMutation({ mutationFn: idOfGroup, onMutate: () => setDone(null), onSuccess: async (id) => { await qc.invalidateQueries({ queryKey: ['engage', 'segments'] }); onWrite(id); } });
  const all = groups.data;

  if (!all) {
    return groups.isError
      ? <div className="lw-notice lw-notice-bad" role="alert"><p><b>I could not load your groups.</b> Nothing is lost.</p><LwButton onClick={() => void groups.refetch()}>Try again</LwButton></div>
      : <div className="lw-groups" aria-hidden>{[0, 1, 2, 3].map((i) => <div key={i} className="lw-group lw-group-wait" />)}</div>;
  }
  if (all.groups[0]?.count === 0) {
    return (
      <section className="lw-notice" data-testid="groups-nobody">
        <p><b>Groups need people first.</b> {isAdmin ? 'Add your customers, and the first groups are here at once.' : 'An admin of your shop can add your customers.'}</p>
        {isAdmin && <LwButton kind="main" onClick={onAddPeople}>Add your customers</LwButton>}
      </section>
    );
  }
  return (
    <section aria-label="Groups">
      <div role="status">{done && <p className="lw-notice lw-notice-good" data-testid="group-done">{done}</p>}</div>
      {write.isError && <p className="lw-notice lw-notice-bad" role="alert">{failure(write.error)}</p>}
      <ul className="lw-groups">
        {all.groups.map((g) => (
          <li key={g.ref} className="lw-group" data-testid={`group-${g.ref}`}>
            <div className="lw-group-faces" aria-hidden>{g.faces.length ? g.faces.map((f) => <Face key={f.id} id={f.id} name={f.name} />) : <span className="lw-face"><Users size={18} /></span>}</div>
            <h2>{g.name}</h2>
            {g.usedBy.length > 0 && <p>“{g.usedBy[0]}” goes to them{g.usedBy.length > 1 ? `, and ${g.usedBy.length - 1} more` : ''}</p>}
            <Link to={peopleIn(g.ref)} className="lw-group-size" aria-label={`${count(g.emailable)} of ${count(g.count)} get your emails. See the people in “${g.name}”`}>
              <b>{count(g.emailable)}</b> <span>{g.count === 0 ? 'Nobody right now' : `of ${count(g.count)} get your emails`}</span>
            </Link>
            {isAdmin && (
              <div className="lw-group-do">
                <LwButton onClick={() => write.mutate(g)} disabled={g.emailable === 0 || write.isPending} aria-label={`Write to them: “${g.name}”`} testId={`group-write-${g.ref}`}>Write to them</LwButton>
                {!g.ready && (
                  <span>
                    <button type="button" onClick={() => { setDone(null); setChanging(g); }} aria-label={`Change “${g.name}”`} data-testid={`group-edit-${g.ref}`}><Pencil size={18} aria-hidden /></button>
                    <button type="button" onClick={() => { setDone(null); setDeleting(g); }} aria-label={`Delete “${g.name}”`} data-testid={`group-delete-${g.ref}`}><Trash2 size={18} aria-hidden /></button>
                  </span>
                )}
              </div>
            )}
          </li>
        ))}
        {!all.hasOrders && (
          <li className="lw-group lw-group-later" data-testid="groups-no-orders">
            <h2>Who bought lately, and who stayed away?</h2>
            <p>I do not know any orders yet. When your store sends them, those groups appear here, and you can make your own.</p>
          </li>
        )}
      </ul>
      {isAdmin && (
        <>
          <GroupDialog asked={making ? 'new' : changing} all={all} onClose={() => { setMaking(false); setChanging(null); }}
            onSaved={({ id, name }, now) => { setMaking(false); setChanging(null); if (now) onWrite(id); else setDone(`“${name}” is saved.`); }} />
          <DeleteGroup group={deleting} onClose={() => setDeleting(null)} onDeleted={(name) => { setDeleting(null); setDone(`“${name}” is deleted. The people are still in your list.`); }} />
        </>
      )}
    </section>
  );
}

function DeleteGroup({ group, onClose, onDeleted }: { group: Group | null; onClose: () => void; onDeleted: (name: string) => void }): JSX.Element {
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: (g: Group) => deleteGroup(g.ref),
    onSuccess: async (_, g) => {
      await Promise.all([['engage', 'groups'], ['engage', 'segments']].map((queryKey) => qc.invalidateQueries({ queryKey })));
      onDeleted(g.name);
    },
  });
  const close = (): void => { remove.reset(); onClose(); };
  return (
    <Dialog.Root open={group !== null} onOpenChange={(o) => { if (!o) close(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="lw-shade" />
        {group && (
          <Dialog.Content className="lw-dialog" data-testid="group-delete"
            onCloseAutoFocus={(e) => { e.preventDefault(); (document.querySelector<HTMLElement>(`[data-testid="group-delete-${group.ref}"]`) ?? document.querySelector<HTMLElement>('[data-testid="make-group"]'))?.focus(); }}>
            <Dialog.Title>Delete “{group.name}”?</Dialog.Title>
            <Dialog.Description className="lw-hint">The people stay in your list, and so does everything you sent to them.</Dialog.Description>
            {remove.isError && <p role="alert" className="lw-problem">{failure(remove.error)}</p>}
            <div className="lw-side-do">
              <LwButton kind="main" onClick={() => remove.mutate(group)} disabled={remove.isPending} testId="group-delete-yes">{remove.isPending ? 'Deleting…' : 'Delete the group'}</LwButton>
              <LwButton onClick={close}>Keep it</LwButton>
            </div>
            <Dialog.Close className="lw-dialog-close" aria-label="Close"><X size={20} aria-hidden /></Dialog.Close>
          </Dialog.Content>
        )}
      </Dialog.Portal>
    </Dialog.Root>
  );
}
