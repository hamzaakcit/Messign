import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { eraseCustomer, exportCustomer, isOwnId } from './customersApi';
import { Button, Field, TextInput } from './ui';

/**
 * When a customer asks for their data, or asks for it to be deleted (WP-35). Admins only. Deleting cannot be undone, so it
 * takes typing the customer ID, or the email address of somebody who came without one.
 */

function save(name: string, doc: unknown): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const failure = (err: unknown): string => {
  const status = (err as { status?: number }).status;
  return status === 409 || status === 400 ? (err as Error).message : 'That did not work. Nothing was changed. Try again.';
};

export function CustomerDataRequests({ id, externalId, email, onErased }: { id: string; externalId: string; email: string | null; onErased: () => void }): JSX.Element {
  const noNumber = isOwnId(externalId);
  /** What the admin types, so nobody deletes the wrong customer with one click. */
  const word = !noNumber ? externalId : email ?? 'DELETE';
  const wordName = !noNumber ? 'customer ID' : email ? 'email address' : 'word DELETE';
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const download = useMutation({
    mutationFn: () => exportCustomer(id),
    onSuccess: (doc) => save(noNumber ? 'customer.json' : `customer-${externalId.replace(/[^A-Za-z0-9._-]+/g, '_')}.json`, doc),
  });
  const erase = useMutation({ mutationFn: () => eraseCustomer(id, externalId), onSuccess: onErased });

  return (
    <section className="mt-8" data-testid="customer-data-requests">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-app-muted">Data requests</h2>
      <p className="mt-2 text-sm text-app-muted">For when this customer asks what you store about them, or asks you to delete it. Each use is recorded in the audit log.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={() => download.mutate()} disabled={download.isPending} testId="customer-export">{download.isPending ? 'Preparing…' : 'Download data'}</Button>
        {!confirming && <Button kind="danger" onClick={() => setConfirming(true)} testId="customer-erase">Delete customer data</Button>}
      </div>
      {download.isError && <p role="alert" className="mt-2 text-sm text-red-600">{failure(download.error)}</p>}
      {download.data && (
        <p role="status" className="mt-2 text-sm text-app-muted">
          {download.data.incomplete.length
            ? `Downloaded, but not complete: there is too much of ${download.data.incomplete.join(', ')} for one file.`
            : 'Downloaded. The file holds personal data: delete it once you have passed it on.'}
        </p>
      )}
      {confirming && (
        <form
          aria-labelledby="customer-erase-title"
          data-testid="customer-erase-form"
          onSubmit={(e) => { e.preventDefault(); if (typed === word && !erase.isPending) erase.mutate(); }}
          className="mt-3 space-y-3 rounded-md border border-red-500/40 bg-red-500/5 p-4 text-sm text-app-text"
        >
          <p id="customer-erase-title" className="font-medium">Delete this customer&apos;s data? This cannot be undone.</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Their name, addresses, activity, message contents and form answers are deleted. Journeys and waiting messages stop.</li>
            <li>Their email address and phone number can never be messaged again from here, not even order messages, and not if they come back.</li>
            <li>{noNumber ? 'If a file lists them again, they are left out.' : 'This customer ID cannot be used again. If your store sends it, it is refused.'}</li>
            <li>Consent and message records stay, without anything that says who it was.</li>
            <li>Only Messign&apos;s copy is deleted. Your store and your email provider keep their own.</li>
          </ul>
          <Field label={`Type the ${wordName} to confirm`} hint={word}>
            <TextInput value={typed} onChange={setTyped} ariaLabel={`Type the ${wordName} to confirm`} testId="customer-erase-confirm" mono />
          </Field>
          {erase.isError && <p role="alert" className="text-red-600">{failure(erase.error)}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" kind="danger" disabled={typed !== word || erase.isPending} testId="customer-erase-submit">{erase.isPending ? 'Deleting…' : 'Delete for good'}</Button>
            <Button onClick={() => { setConfirming(false); setTyped(''); erase.reset(); }} disabled={erase.isPending}>Cancel</Button>
          </div>
        </form>
      )}
    </section>
  );
}
