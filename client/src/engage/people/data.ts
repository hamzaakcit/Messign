import { isOwnId } from '../customersApi';

/** Giving a person their data, and deleting it (WP-35): what the old and the new screen share. */

function save(name: string, doc: unknown): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const saveCustomer = (externalId: string, doc: unknown): void =>
  save(isOwnId(externalId) ? 'customer.json' : `customer-${externalId.replace(/[^A-Za-z0-9._-]+/g, '_')}.json`, doc);

/** What the server says when it refused on purpose; anything else is a failure that changed nothing. */
export const failure = (err: unknown): string => {
  const { status } = err as { status?: number };
  return status === 409 || status === 400 ? (err as Error).message : 'That did not work. Nothing was changed. Try again.';
};
