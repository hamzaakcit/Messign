import { containsPersonalData } from '../copy/personalData.js';

export const KLING_REEL_ENDPOINT = 'kling/v4/image-to-video';

export const reelProfiles = {
  fast: { id: 'fast', endpoint: 'fal-ai/veo3.1/fast/image-to-video', seconds: 6, costCents: 60 },
  studio: { id: 'studio', endpoint: 'fal-ai/veo3.1/image-to-video', seconds: 8, costCents: 160 },
  // Kling SDR 1080p is 23.5 cents per second. Reserve whole cents rounded up.
  extended_15: { id: 'extended_15', endpoint: KLING_REEL_ENDPOINT, seconds: 15, costCents: 353 },
  extended_30: { id: 'extended_30', endpoint: KLING_REEL_ENDPOINT, seconds: 30, costCents: 705 },
} as const;

export const reelMotions = {
  push_in: 'Make a slow, smooth forward camera move toward the subject.',
  reveal: 'Start from the reference composition and pull back gently to reveal the scene around it.',
  ambient: 'Keep the camera steady. Add gentle motion to the light and background.',
} as const;

export type ReelProfile = keyof typeof reelProfiles;
export type ReelMotion = keyof typeof reelMotions;

/** Max length per storyboard shot (cinematic prompts need room; was 380 and Lucy paraphrased them away). */
export const REEL_SHOT_MAX_CHARS = 900;

export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class ReelError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

export function reelInput(body: Record<string, unknown> | undefined) {
  const { profile, motion, requestKey, costCents, shots, withAudio } = body ?? {};
  if (typeof profile !== 'string' || !Object.hasOwn(reelProfiles, profile)
      || typeof motion !== 'string' || !Object.hasOwn(reelMotions, motion)
      || typeof requestKey !== 'string' || !uuid.test(requestKey)) {
    throw new ReelError(400, 'Choose a video quality and motion preset.');
  }
  const quality = reelProfiles[profile as ReelProfile];
  if (costCents !== quality.costCents) throw new ReelError(409, 'The video estimate changed. Refresh and confirm the new amount.');
  let scene: string | undefined;
  if (shots !== undefined) {
    if (!Array.isArray(shots) || shots.length < 3 || shots.length > 6
        || shots.some((shot) => typeof shot !== 'string' || !shot.trim() || shot.length > REEL_SHOT_MAX_CHARS)) {
      throw new ReelError(422, 'Provide three to six storyboard directions.');
    }
    scene = shots.map((shot: string, index) => `${index + 1}. ${shot.replace(/\s+/g, ' ').trim()}`).join('\n');
    if (containsPersonalData(scene)) throw new ReelError(422, 'Remove personal contact or account details from the storyboard.');
  }
  // Veo Fast/Studio default to audio on. Kling has no audio switch — force off.
  const audio = quality.endpoint === KLING_REEL_ENDPOINT ? false : withAudio !== false;
  return { quality, motion: motion as ReelMotion, requestKey, scene, withAudio: audio };
}
