/**
 * The Instagram Content Publishing calls (container → status → publish) on the Meta Graph API.
 * One place for the API version, the token header and the reading of Meta's error body, so photo, story,
 * carousel and Reel publishing fail with the same plain explanation.
 */

export const META_GRAPH_VERSION = 'v27.0';
export const META_GRAPH_BASE = `https://graph.facebook.com/${META_GRAPH_VERSION}`;

export type InstagramErrorKind = 'reconnect' | 'permission' | 'rate_limit' | 'media' | 'not_ready' | 'unconfirmed' | 'other';

export class InstagramGraphError extends Error {
  constructor(
    message: string,
    readonly kind: InstagramErrorKind,
    readonly code: number | null = null,
    readonly subcode: number | null = null,
  ) {
    super(message);
    this.name = 'InstagramGraphError';
  }
}

interface GraphErrorBody {
  error?: { message?: string; code?: number; error_subcode?: number; error_user_msg?: string };
}

/** Meta's error body → what the person can do about it. The token never appears in the message. */
export function graphError(status: number, body: unknown, token: string): InstagramGraphError {
  const detail = (body as GraphErrorBody | null)?.error;
  const code = detail?.code ?? null;
  const subcode = detail?.error_subcode ?? null;
  const said = (detail?.error_user_msg || detail?.message || `HTTP ${status}`)
    .split(token || '\u0000').join('[token]')
    .slice(0, 300);
  const build = (message: string, kind: InstagramErrorKind) => new InstagramGraphError(message, kind, code, subcode);

  if (code === 190 || code === 102) {
    return build('The Instagram access token has expired or was revoked. Please reconnect Instagram with a long-lived token.', 'reconnect');
  }
  // 9007 / 2207027: the container exists but Meta has not finished processing it.
  if (code === 9007 || subcode === 2207027) return build('Instagram is still processing the media.', 'not_ready');
  if (code === 10 || (code !== null && code >= 200 && code < 300)) {
    return build(`The Instagram token cannot publish. It needs the instagram_content_publish permission. Meta said: ${said}`, 'permission');
  }
  if (code === 4 || code === 9 || code === 17 || code === 32 || subcode === 2207042) {
    return build(`Instagram's publishing limit was reached. Try again later. Meta said: ${said}`, 'rate_limit');
  }
  if (status >= 500) return build(`Instagram is temporarily unavailable (${status}). Try again shortly.`, 'unconfirmed');
  return build(`Instagram rejected the request: ${said}`, 'media');
}

async function graphRequest<T>(url: URL, token: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  const { timeoutMs = 20_000, ...rest } = init;
  let response: Response;
  try {
    response = await fetch(url.toString(), {
      ...rest,
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new InstagramGraphError('Instagram did not answer in time.', 'unconfirmed');
  }
  const body = await response.json().catch(() => null) as unknown;
  if (!response.ok) throw graphError(response.status, body, token);
  if (!body || typeof body !== 'object') throw new InstagramGraphError('Instagram sent an unreadable answer.', 'unconfirmed');
  return body as T;
}

function validId(id: unknown): string {
  if (typeof id !== 'string' || !/^[\w-]{1,100}$/.test(id)) {
    throw new InstagramGraphError('Instagram returned an invalid id.', 'unconfirmed');
  }
  return id;
}

export async function createInstagramContainer(accountId: string, token: string, params: Record<string, string>): Promise<string> {
  if (!/^\d+$/.test(accountId)) {
    throw new InstagramGraphError('The connected Instagram account id is invalid. Please reconnect Instagram.', 'reconnect');
  }
  const result = await graphRequest<{ id?: string }>(new URL(`${META_GRAPH_BASE}/${accountId}/media`), token, {
    method: 'POST', body: new URLSearchParams(params), timeoutMs: 30_000,
  });
  return validId(result.id);
}

export type ContainerStatusCode = 'IN_PROGRESS' | 'FINISHED' | 'PUBLISHED' | 'ERROR' | 'EXPIRED';

export async function getContainerStatus(containerId: string, token: string): Promise<{ code: ContainerStatusCode; detail: string }> {
  const url = new URL(`${META_GRAPH_BASE}/${containerId}`);
  url.searchParams.set('fields', 'status_code,status');
  const result = await graphRequest<{ status_code?: string; status?: string }>(url, token, { timeoutMs: 10_000 });
  const code = (['FINISHED', 'PUBLISHED', 'ERROR', 'EXPIRED'] as const).find((value) => value === result.status_code) ?? 'IN_PROGRESS';
  return { code, detail: String(result.status ?? '').slice(0, 300) };
}

export async function publishInstagramContainer(accountId: string, token: string, containerId: string): Promise<string> {
  const result = await graphRequest<{ id?: string }>(new URL(`${META_GRAPH_BASE}/${accountId}/media_publish`), token, {
    method: 'POST', body: new URLSearchParams({ creation_id: containerId }), timeoutMs: 30_000,
  });
  return validId(result.id);
}

/** The public link of a published post. The post is already live, so a failure here is not a publish failure. */
export async function getInstagramPermalink(mediaId: string, token: string): Promise<string | null> {
  if (!/^\d+$/.test(mediaId) && !mediaId.startsWith('media-')) return null;
  const url = new URL(`${META_GRAPH_BASE}/${mediaId}`);
  url.searchParams.set('fields', 'permalink');
  try {
    const result = await graphRequest<{ permalink?: string }>(url, token, { timeoutMs: 8_000 });
    return result.permalink?.startsWith('https://') ? result.permalink : null;
  } catch {
    return null;
  }
}

/** Reads the publishing quota. It needs instagram_content_publish, so it also proves the token can publish. */
export async function assertCanPublish(accountId: string, token: string): Promise<void> {
  const url = new URL(`${META_GRAPH_BASE}/${accountId}/content_publishing_limit`);
  url.searchParams.set('fields', 'quota_usage');
  await graphRequest(url, token, { timeoutMs: 10_000 });
}
