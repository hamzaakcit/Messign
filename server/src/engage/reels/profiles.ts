import { containsPersonalData } from '../copy/personalData.js';

export const KLING_REEL_ENDPOINT = 'kling/v4/image-to-video';

/**
 * `costCents` is the silent price and `audioCostCents` the price with Veo's soundtrack (fal list prices at 720p/1080p,
 * checked 2026-12: Veo 3.1 Fast $0.10/s silent and $0.15/s with audio; Veo 3.1 $0.20/s and $0.40/s). Reserving the
 * silent price for an audio render let the monthly cap spend up to twice its limit.
 */
export const reelProfiles = {
  fast: { id: 'fast', endpoint: 'fal-ai/veo3.1/fast/image-to-video', seconds: 6, costCents: 60, audioCostCents: 90 },
  studio: { id: 'studio', endpoint: 'fal-ai/veo3.1/image-to-video', seconds: 8, costCents: 160, audioCostCents: 320 },
  // Kling SDR 1080p is 23.5 cents per second. Reserve whole cents rounded up. No audio switch.
  extended_15: { id: 'extended_15', endpoint: KLING_REEL_ENDPOINT, seconds: 15, costCents: 353, audioCostCents: 353 },
  extended_30: { id: 'extended_30', endpoint: KLING_REEL_ENDPOINT, seconds: 30, costCents: 705, audioCostCents: 705 },
} as const;

export const reelMotions = {
  push_in: 'Make a slow, smooth forward camera move toward the subject.',
  reveal: 'Start from the reference composition and pull back gently to reveal the scene around it.',
  ambient: 'Keep the camera steady. Add gentle motion to the light and background.',
} as const;

/** No 4K: Instagram accepts at most 1920 pixels across, and a 9:16 4K frame is 2160. */
export const reelResolutions = ['720p', '1080p'] as const;

export type ReelProfile = keyof typeof reelProfiles;
export type ReelMotion = keyof typeof reelMotions;
export type ReelResolution = (typeof reelResolutions)[number];

/**
 * Fal OpenAPI maxLength for Veo 3.1 image-to-video `prompt`.
 * @see https://fal.ai/models/fal-ai/veo3.1/image-to-video/api
 */
export const FAL_VEO_PROMPT_MAX_CHARS = 20_000;
/**
 * Fal OpenAPI maxLength for Kling v4 image-to-video `prompt`.
 * @see https://fal.ai/models/kling/v4/image-to-video/api
 */
export const FAL_KLING_PROMPT_MAX_CHARS = 26_000;
/** Reserved for lock/camera wrapper text prepended in submitFalReel. */
export const REEL_PROMPT_WRAPPER_CHARS = 900;
/** Combined storyboard/scene text (Veo is the tighter prompt cap). */
export const REEL_SCENE_MAX_CHARS = FAL_VEO_PROMPT_MAX_CHARS - REEL_PROMPT_WRAPPER_CHARS;
/**
 * Per storyboard shot. Six shots plus numbering must fit REEL_SCENE_MAX_CHARS.
 * Was 380 (then 900) — both truncated cinematic Fal-sized prompts.
 */
export const REEL_SHOT_MAX_CHARS = 3_000;
/**
 * Cover still / Flux T2I prompt budget (falImageGeneration truncates at 8000).
 */
export const REEL_COVER_PROMPT_MAX_CHARS = 8_000;
/** Veo `negative_prompt` practical cap used elsewhere in the image stack. */
export const FAL_NEGATIVE_PROMPT_MAX_CHARS = 2_000;

export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class ReelError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

function asResolution(value: unknown): ReelResolution {
  if (typeof value === 'string' && (reelResolutions as readonly string[]).includes(value)) {
    return value as ReelResolution;
  }
  return '1080p';
}

/**
 * Validate a generate-video body. Accepts numbered shots and/or a full Fal `prompt`.
 */
export function reelInput(body: Record<string, unknown> | undefined) {
  const { profile, motion, requestKey, costCents, shots, withAudio, prompt, negativePrompt, resolution, seed } = body ?? {};
  if (typeof profile !== 'string' || !Object.hasOwn(reelProfiles, profile)
      || typeof motion !== 'string' || !Object.hasOwn(reelMotions, motion)
      || typeof requestKey !== 'string' || !uuid.test(requestKey)) {
    throw new ReelError(400, 'Choose a video quality and motion preset.');
  }
  const quality = reelProfiles[profile as ReelProfile];
  // Veo Fast/Studio default to audio on. Kling has no audio switch — force off.
  const audio = quality.endpoint === KLING_REEL_ENDPOINT ? false : withAudio !== false;
  const reserveCents = audio ? quality.audioCostCents : quality.costCents;
  if (costCents !== reserveCents) throw new ReelError(409, 'The video estimate changed. Refresh and confirm the new amount.');

  let scene: string | undefined;
  if (typeof prompt === 'string' && prompt.trim()) {
    scene = prompt.replace(/\s+/g, ' ').trim();
    if (scene.length > REEL_SCENE_MAX_CHARS) {
      throw new ReelError(422, `Keep the video prompt under ${REEL_SCENE_MAX_CHARS} characters (Fal Veo limit minus wrapper).`);
    }
  } else if (shots !== undefined) {
    if (!Array.isArray(shots) || shots.length < 3 || shots.length > 6
        || shots.some((shot) => typeof shot !== 'string' || !shot.trim() || shot.length > REEL_SHOT_MAX_CHARS)) {
      throw new ReelError(422, 'Provide three to six storyboard directions, or one full video prompt.');
    }
    scene = shots.map((shot: string, index) => `${index + 1}. ${shot.replace(/\s+/g, ' ').trim()}`).join('\n');
    if (scene.length > REEL_SCENE_MAX_CHARS) {
      throw new ReelError(422, `Combined storyboard is over ${REEL_SCENE_MAX_CHARS} characters.`);
    }
  }
  if (scene && containsPersonalData(scene)) {
    throw new ReelError(422, 'Remove personal contact or account details from the storyboard.');
  }

  let negative: string | undefined;
  if (typeof negativePrompt === 'string' && negativePrompt.trim()) {
    negative = negativePrompt.replace(/\s+/g, ' ').trim().slice(0, FAL_NEGATIVE_PROMPT_MAX_CHARS);
    if (containsPersonalData(negative)) {
      throw new ReelError(422, 'Remove personal contact or account details from the negative prompt.');
    }
  }

  let seedValue: number | undefined;
  if (seed != null && seed !== '') {
    const n = typeof seed === 'number' ? seed : Number(seed);
    if (!Number.isInteger(n) || n < 0 || n > 2_147_483_646) {
      throw new ReelError(422, 'Seed must be a whole number in the Fal range.');
    }
    seedValue = n;
  }

  return {
    quality,
    reserveCents,
    motion: motion as ReelMotion,
    requestKey,
    scene,
    withAudio: audio,
    negativePrompt: negative,
    resolution: asResolution(resolution),
    seed: seedValue,
  };
}
