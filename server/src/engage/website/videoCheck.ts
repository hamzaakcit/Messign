import { WebsiteError } from './errors.js';
import { fetchPinned, type AddressResolver } from './filePin.js';
import { getInstallation } from './installations.js';

/**
 * Looks at a video or GIF before a pop-up may use it as its background (PX-16, ADR-061). The file stays where the shop hosts
 * it, so its size can only be known by fetching it: with the same pinned, https-only fetcher that reads a shop's look, and
 * never more than the limit. Nothing is kept. A shop can put a larger file under the same address later; this cannot see that.
 */

export const VIDEO_MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 20_000;

export const videoCheckDeps: { fetch: typeof fetchPinned; resolver?: AddressResolver } = { fetch: fetchPinned };

/** By its first bytes, not by what the address or the server says. QuickTime files start like MP4, but most browsers do not play them. */
export function videoKind(body: Buffer): 'video' | 'gif' | null {
  const at = (from: number, to: number): string => body.toString('latin1', from, to);
  if (/^GIF8[79]a$/.test(at(0, 6))) return 'gif';
  if (at(4, 8) === 'ftyp' && at(8, 12) !== 'qt  ') return 'video';
  return body.length > 4 && body.readUInt32BE(0) === 0x1a45dfa3 ? 'video' : null; // WebM
}

export async function checkVideo(orgId: string, installationId: string, address: unknown): Promise<{ kind: 'video' | 'gif'; sizeBytes: number }> {
  await getInstallation(orgId, installationId); // 404s if this website isn't this shop's
  const refuse = (message: string): never => { throw new WebsiteError(400, message, 'invalid'); };
  let url: URL | null = null;
  try { url = new URL(typeof address === 'string' && address.length <= 2000 ? address : ''); } catch { /* said below */ }
  if (url?.protocol !== 'https:') return refuse('Enter the full address of the file, starting with https://.');
  const { fetch, resolver } = videoCheckDeps;
  const file = await fetch(url.toString(), { maxBytes: VIDEO_MAX_BYTES, accept: 'video/mp4,video/webm,image/gif', timeoutMs: TIMEOUT_MS, resolver });
  if ('error' in file) {
    if (file.error === 'too_large') return refuse('The file is larger than 5 MB. Visitors on a phone pay for every megabyte, so use a shorter or smaller one.');
    return refuse(file.error === 'timeout' ? 'The file took too long to load.' : 'There is no file that everybody can open at this address.');
  }
  const kind = videoKind(file.body);
  if (!kind) return refuse('This is not a video. Use the address of an MP4, WebM or GIF file itself, not of a page that shows it, such as YouTube.');
  // The website script goes by the address: it cannot see inside a file before loading it.
  if ((kind === 'gif') !== /\.gif$/i.test(url.pathname)) return refuse(kind === 'gif' ? 'The address of a GIF has to end in .gif.' : 'The address ends in .gif, but the file is a video.');
  return { kind, sizeBytes: file.body.length };
}
