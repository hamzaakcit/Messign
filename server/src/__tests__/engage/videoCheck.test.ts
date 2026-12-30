import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { getInstallation } = vi.hoisted(() => ({ getInstallation: vi.fn() }));
vi.mock('../../engage/website/installations.js', () => ({ getInstallation }));

import { checkVideo, videoCheckDeps, videoKind, VIDEO_MAX_BYTES } from '../../engage/website/videoCheck.js';

/** The look at a video or GIF before a pop-up may use it (PX-16, ADR-061). No network: only what is done with the answer. */

const bytes = (...parts: Array<string | number[]>): Buffer => Buffer.concat(parts.map((p) => (typeof p === 'string' ? Buffer.from(p, 'latin1') : Buffer.from(p))));
const MP4 = bytes([0, 0, 0, 32], 'ftypisom', 'x'.repeat(100));
const WEBM = bytes([0x1a, 0x45, 0xdf, 0xa3], 'webm');
const GIF = bytes('GIF89a', 'xx');
const MOV = bytes([0, 0, 0, 20], 'ftypqt  ');
const real = videoCheckDeps.fetch;
const fetch = vi.fn();
const check = (url: unknown) => checkVideo('org', 'inst', url);

beforeEach(() => { getInstallation.mockReset().mockResolvedValue({ id: 'inst' }); fetch.mockReset().mockResolvedValue({ status: 200, body: MP4 }); videoCheckDeps.fetch = fetch as never; });
afterEach(() => { videoCheckDeps.fetch = real; });

describe('the check of a video', () => {
  it('knows a file by its first bytes', () => {
    expect([MP4, WEBM, GIF, MOV, bytes('<!doctype html>'), Buffer.alloc(0), bytes([0x1a])].map(videoKind)).toEqual(['video', 'video', 'gif', null, null, null, null]);
  });
  it('accepts an MP4, a WebM and a GIF, and never reads more than the limit', async () => {
    expect(await check('https://shop.example/a.mp4')).toEqual({ kind: 'video', sizeBytes: MP4.length });
    expect(fetch).toHaveBeenCalledWith('https://shop.example/a.mp4', expect.objectContaining({ maxBytes: VIDEO_MAX_BYTES }));
    fetch.mockResolvedValue({ status: 200, body: GIF });
    expect((await check('https://shop.example/a.GIF?v=2')).kind).toBe('gif');
  });
  it.each(['http://shop.example/a.mp4', 'javascript:alert(1)', 'a.mp4', '', undefined, 7, `https://shop.example/${'a'.repeat(2000)}`])('asks for a full https address instead of %s, without fetching anything', async (url) => {
    await expect(check(url)).rejects.toMatchObject({ status: 400, message: expect.stringContaining('https://') });
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([
    [{ error: 'too_large' }, 'larger than 5 MB'], [{ error: 'timeout' }, 'too long'], [{ error: 'blocked' }, 'everybody can open'],
    [{ status: 200, body: bytes('<!doctype html><title>YouTube') }, 'YouTube'], [{ status: 200, body: GIF }, 'has to end in .gif'], [{ status: 200, body: MOV }, 'not a video'],
  ])('says what is wrong: %j', async (answer, words) => {
    fetch.mockResolvedValue(answer);
    await expect(check('https://shop.example/a.mp4')).rejects.toMatchObject({ status: 400, message: expect.stringContaining(words) });
  });
  it('refuses a video that calls itself a GIF: the website goes by the address', async () => {
    await expect(check('https://shop.example/a.gif')).rejects.toMatchObject({ message: expect.stringContaining('the file is a video') });
  });
  it('looks at nothing for a website of another shop', async () => {
    getInstallation.mockRejectedValue(Object.assign(new Error('Not found'), { status: 404 }));
    await expect(check('https://shop.example/a.mp4')).rejects.toMatchObject({ status: 404 });
    expect(fetch).not.toHaveBeenCalled();
  });
});

/** The real fetcher: an address inside a network of ours is never opened. */
it.each(['https://127.0.0.1/a.mp4', 'https://localhost/a.mp4', 'https://169.254.169.254/a.mp4', 'https://[::1]/a.mp4', 'https://10.0.0.8/a.mp4'])('never opens %s', async (url) => {
  videoCheckDeps.fetch = real;
  await expect(check(url)).rejects.toMatchObject({ status: 400 });
});
