import { KLING_REEL_ENDPOINT, reelMotions, type ReelMotion } from './profiles.js';

const QUEUE = 'https://queue.fal.run';
const REQUEST_ID = /^[a-z0-9-]{8,100}$/i;

export class FalReelError extends Error {
  constructor(public readonly status: number) { super(`Fal video request returned ${status}`); }
}

async function request(path: string, key: string, body?: object): Promise<unknown> {
  const response = await fetch(`${QUEUE}/${path}`, {
    method: body ? 'POST' : 'GET',
    signal: AbortSignal.timeout(12_000),
    redirect: 'error',
    headers: { Authorization: `Key ${key}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new FalReelError(response.status);
  return response.json();
}

export async function submitFalReel(
  key: string,
  endpoint: string,
  seconds: number,
  imageUrl: string,
  motion: ReelMotion,
  scene?: string,
  withAudio = true,
) {
  const direction = scene
    ? `Lock to the supplied image as beat 1 — same subject, wardrobe, setting, colors and framing. Animate these visual beats in order within ${seconds} seconds. Beat 1 must stay recognizable as the still; later beats may evolve from it without jumping to an unrelated scene.\n${scene}\nCamera direction where it fits the action: ${reelMotions[motion]} `
    : `${reelMotions[motion]} `;
  const prompt = `${direction}Preserve the subject's shape, colors, lettering and identity. Keep the subject in frame. Do not add text, logos or claims.`;
  const body = endpoint === KLING_REEL_ENDPOINT ? {
    start_image_url: imageUrl,
    prompt: `${prompt} Keep dialogue and music out of the scene.`,
    duration: seconds,
    resolution: '1080p',
    hdr: false,
  } : {
    image_url: imageUrl,
    prompt,
    duration: `${seconds}s`,
    aspect_ratio: '9:16',
    resolution: '1080p',
    // Veo Fast/Studio can synthesize a soundtrack. Kling has no audio switch here.
    generate_audio: withAudio,
  };
  const response = await request(endpoint, key, body) as { request_id?: unknown } | null;
  if (typeof response?.request_id !== 'string' || !REQUEST_ID.test(response.request_id)) {
    throw new Error('Fal did not return a valid request id');
  }
  return response.request_id;
}

export async function checkFalReel(key: string, endpoint: string, requestId: string) {
  if (!REQUEST_ID.test(requestId)) throw new Error('Invalid Fal request id');
  // Fal returns status/result URLs at submission. Reconstruct the documented base route so redirects and response URLs
  // can never influence the host or path that receives the organization's API key.
  const requestPath = `${endpoint.split('/').slice(0, 2).join('/')}/requests/${requestId}`;
  const response = await request(`${requestPath}/status`, key) as { status?: string } | null;
  if (response?.status === 'IN_QUEUE') return { status: 'queued' } as const;
  if (response?.status === 'IN_PROGRESS') return { status: 'rendering' } as const;
  if (response?.status !== 'COMPLETED') throw new Error('Unrecognized Fal queue status');
  const result = await request(requestPath, key) as { video?: { url?: unknown } } | null;
  if (typeof result?.video?.url !== 'string') throw new Error('Fal result did not include video');
  return { status: 'ready', url: result.video.url } as const;
}
