import { API_ORIGIN } from '@/lib/apiCore';

/**
 * Joining a shop with an invitation (LW-10). Mirrors server/src/engage/joinRoutes.ts. The person has no account yet, so this
 * talks to the public routes directly and not through the signed-in client, which would sign somebody else out on a refusal.
 * The secret of the link goes in the body, never in an address.
 */
export interface Invitation { shop: string | null; email: string; role: 'admin' | 'member'; invitedBy: string | null }
export type JoinAnswer<T> = { ok: true; value: T } | { ok: false; why: 'gone' | 'taken' | 'name' | 'password' | 'many' | 'failed' };

const WHY = { link_gone: 'gone', has_account: 'taken', name_invalid: 'name', too_simple: 'password' } as const;

async function post<T>(path: string, body: unknown): Promise<JoinAnswer<T>> {
  try {
    const res = await fetch(`${API_ORIGIN}/api/engage/join${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
    const answer = (await res.json().catch(() => ({}))) as T & { code?: string };
    if (res.ok) return { ok: true, value: answer };
    return { ok: false, why: res.status === 429 ? 'many' : WHY[answer.code as keyof typeof WHY] ?? 'failed' };
  } catch {
    return { ok: false, why: 'failed' };
  }
}
export const lookAtInvitation = (token: string): Promise<JoinAnswer<Invitation>> => post('/look', { token });
export const joinShop = (token: string, name: string, password: string): Promise<JoinAnswer<{ email: string }>> => post('', { token, name, password });
