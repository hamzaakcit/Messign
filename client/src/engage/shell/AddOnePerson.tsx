import { useRef, useState, type FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, X } from 'lucide-react';
import { createCustomer } from '../customersApi';
import { failure } from '../people/data';
import { LwButton } from './parts';

/** Adding somebody the shop knows (LW-04). A yes needs the place where it was said: it is kept as the proof. */
export function AddOnePerson({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (id: string) => void }): JSX.Element {
  /** The panel of the new person takes the focus then. */
  const added = useRef(false);
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="lw-shade" />
        <Dialog.Content className="lw-dialog" aria-describedby={undefined} onCloseAutoFocus={(e) => { e.preventDefault(); if (!added.current) document.querySelector<HTMLElement>('[data-testid="new-customer"], [data-testid="add-your-customers"]')?.focus(); added.current = false; }} data-testid="add-one-person">
          <Form onAdded={(id) => { added.current = true; onAdded(id); }} />
          <Dialog.Close className="lw-dialog-close" aria-label="Close"><X size={20} aria-hidden /></Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function Form({ onAdded }: { onAdded: (id: string) => void }): JSX.Element {
  const qc = useQueryClient();
  const [v, setV] = useState({ name: '', email: '', phone: '', number: '', yes: false, whatsapp: false, where: '' });
  const [tried, setTried] = useState(false);
  const set = (key: keyof typeof v) => (e: { target: { value: string } }): void => setV((o) => ({ ...o, [key]: e.target.value }));
  const [email, phone, number, where] = [v.email, v.phone, v.number, v.where].map((s) => s.trim()) as [string, string, string, string];

  const problem = email && !EMAIL.test(email) ? 'This does not look like an email address.'
    : !email && !phone && !number ? 'Enter their email address.'
      : v.yes && !email ? 'They said yes to emails, so enter their email address.'
        : v.whatsapp && !phone ? 'They said yes to WhatsApp, so enter their phone number.'
          : (v.yes || v.whatsapp) && !where ? 'Say where they said yes. It is kept as the proof.' : null;

  const add = useMutation({
    mutationFn: () => {
      const words = v.name.trim().split(/\s+/).filter(Boolean);
      const lastName = words.length > 1 ? words.pop()! : null;
      return createCustomer({
        external_id: number || null, first_name: words.join(' ') || null, last_name: lastName, email: email || null, phone: phone || null,
        email_consent: v.yes, whatsapp_consent: v.whatsapp, consent_note: v.yes || v.whatsapp ? where : null,
      });
    },
    onSuccess: async (p) => { await qc.invalidateQueries({ queryKey: ['engage', 'customers'] }); onAdded(p.id); },
  });
  const submit = (e: FormEvent): void => { e.preventDefault(); setTried(true); if (!problem && !add.isPending) add.mutate(); };
  const said = tried && problem ? problem : add.isError ? failure(add.error) : null;

  /** Asked right under the yes it belongs to. */
  const place = (
    <>
      <label className="lw-label" htmlFor="one-where">Where did they say yes?</label>
      <input id="one-where" className="lw-input" value={v.where} onChange={set('where')} autoComplete="off" placeholder="Paper form in the shop, 12 March" data-testid="one-where" />
    </>
  );
  return (
    <form onSubmit={submit} noValidate>
      <Dialog.Title>Add one person</Dialog.Title>
      <label className="lw-label" htmlFor="one-name">Name</label>
      <input id="one-name" className="lw-input" value={v.name} onChange={set('name')} autoComplete="off" data-testid="one-name" />
      <label className="lw-label" htmlFor="one-email">Email</label>
      <input id="one-email" className="lw-input" type="email" value={v.email} onChange={set('email')} autoComplete="off" spellCheck={false} data-testid="one-email" />
      <label className="lw-tick">
        <input type="checkbox" checked={v.yes} onChange={(e) => setV((o) => ({ ...o, yes: e.target.checked }))} data-testid="one-yes" />
        <span><b>They said yes to emails</b><small>Without a yes they are added, but get no campaigns.</small></span>
      </label>
      {v.yes && place}
      <details className="lw-their-data">
        <summary>Phone, WhatsApp and customer number<ChevronDown size={18} aria-hidden /></summary>
        <label className="lw-label" htmlFor="one-phone">Phone</label>
        <input id="one-phone" className="lw-input" type="tel" value={v.phone} onChange={set('phone')} autoComplete="off" placeholder="0532 123 45 67" data-testid="one-phone" />
        <label className="lw-tick">
          <input type="checkbox" checked={v.whatsapp} onChange={(e) => setV((o) => ({ ...o, whatsapp: e.target.checked }))} data-testid="one-whatsapp" />
          <span><b>They said yes to WhatsApp messages</b></span>
        </label>
        {v.whatsapp && !v.yes && place}
        <label className="lw-label" htmlFor="one-number">Customer number<small>Only if your store has one</small></label>
        <input id="one-number" className="lw-input" value={v.number} onChange={set('number')} autoComplete="off" spellCheck={false} data-testid="one-number" />
      </details>
      {said && <p role="alert" className="lw-problem" data-testid="one-problem">{said}</p>}
      <div className="lw-side-do lw-side-row">
        <LwButton type="submit" kind="main" disabled={add.isPending} testId="one-add">{add.isPending ? 'Adding…' : 'Add them'}</LwButton>
      </div>
    </form>
  );
}
