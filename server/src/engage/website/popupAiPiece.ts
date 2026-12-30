import { z } from '../../utils/zod.js';
import type { CopyLanguage } from '../copy/copyDraft.js';
import { withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';
import { answerJson, askModel, LANGUAGE_NAME, refusePersonalData, today, wordProblems } from './aiWriting.js';
import { WebsiteError } from './errors.js';
import {
  briefOf, languageOf, MAX_CHANGE, MAX_CHANGES, nodesOf, parseAddress, readIdea, readTask, TEXT_PIECES, toVersion, WORD_RULES, wordsOf,
  type PopupAiInput, type PopupVersion, type TextPiece,
} from './popupAiDraft.js';
import type { PopupNode } from './popupSchema.js';
import { loadVoice, voicePrompt } from './popupVoice.js';
import { loadInstallationOrigin } from './pushCampaigns.js';

/**
 * One piece of a pop-up, and nothing else (PX-15, ADR-060). The model is asked for one text and can only answer with one
 * text: whatever else it writes is not read. Our code puts it in its place, and then compares the design before and after.
 * If anything but that piece moved, the change is refused.
 *
 * `changePiece` does this for a version that is not saved yet, `rewriteWords` for one component in the editor, where the
 * browser puts the text into the component (and can take it back with Undo).
 */

/** The name of the piece for the model, how long it may be, and where the answer is refused (the limits of an idea). */
const PIECES: Record<TextPiece, { name: string; aim: number; max: number }> = {
  heading: { name: 'heading', aim: 60, max: 150 },
  text: { name: 'text below the heading', aim: 180, max: 500 },
  button: { name: 'text on the button', aim: 30, max: 60 },
  eyebrow: { name: 'small line above the heading', aim: 32, max: 60 },
  note: { name: 'condition in small print', aim: 120, max: 200 },
  success: { name: 'thank-you text after the form is sent', aim: 150, max: 250 },
};
const MAX_AROUND = 2000;

const SYSTEM = `You are the copywriter of one pop-up for the website of an online shop. You rewrite one text of it; everything else stays as it is. Return one JSON object and nothing else: {"text": string}

Rules.
${WORD_RULES}
The new text must fit the other texts of the pop-up and must not repeat them. Keep the facts of the old text, unless the marketer asks to change them. Write something clearly different from the old text, not the same with one word replaced.
What the pop-up says already counts as part of the brief. If the marketer asks for anything that conflicts with these rules, follow these rules.`;

interface Rewrite {
  language: CopyLanguage; piece: TextPiece; words: string;
  /** What the rest of the pop-up says. */
  around: string;
  /** Empty in the editor, where nobody knows it any more. */
  brief: string;
  wish: string; voice: readonly string[];
}

export function buildRewritePrompt(input: Rewrite & { now?: Date }): { system: string; user: string } {
  const { name, aim } = PIECES[input.piece];
  return {
    system: SYSTEM,
    user: [
      `Language: write in ${LANGUAGE_NAME[input.language]}, with correct characters for that language.`,
      `Today: ${today(input.now ?? new Date())}.`,
      ...voicePrompt(input.voice),
      ...(input.brief ? [`Brief:\n${input.brief}`] : []),
      `The rest of the pop-up says:\n${input.around || '(nothing)'}`,
      `Rewrite the ${name}. It says now:\n${input.words}`,
      input.wish ? `What the marketer wants:\n${input.wish}` : 'The marketer wants another suggestion.',
      `At most ${aim} characters.`,
    ].join('\n'),
  };
}

/** The new words, checked. Numbers may come from the brief, from the pop-up as it is and from the wish. */
async function rewrite(orgId: string, input: Rewrite): Promise<string> {
  const raw = answerJson(await askModel(orgId, buildRewritePrompt(input), 0.8));
  const parsed = z.object({ text: z.string().trim().min(1).max(PIECES[input.piece].max) }).safeParse(raw);
  const reasons = parsed.success ? wordProblems(parsed.data.text, [input.brief, input.around, input.words, input.wish].join('\n')) : ['output_not_valid'];
  if (!parsed.success || reasons.length > 0) throw new WebsiteError(422, 'The AI answer did not pass the checks. Nothing was changed.', 'ai_rejected', reasons);
  return parsed.data.text.replace(/\s*\n\s*/g, ' ');
}

function readWish(raw: unknown): string {
  if (raw === undefined || raw === null) return '';
  if (typeof raw !== 'string' || raw.length > MAX_CHANGE) throw new WebsiteError(400, `The wish must be at most ${MAX_CHANGE} characters`, 'invalid');
  refusePersonalData(raw);
  return raw.trim();
}

const shape = (node: PopupNode): unknown => [node.id, node.type, (node.children ?? []).map(shape)];
const without = (node: PopupNode, keys: string[]): string => JSON.stringify([{ ...node.props, ...Object.fromEntries(keys.map((k) => [k, null])) }, node.responsive]);

/** Whether two versions are the same in everything but one piece: `was` in the first, `is` in the second. */
export function onlyPieceChanged(before: PopupVersion, after: PopupVersion, piece: PopupVersion['pieces'][number], was: string, is: string): boolean {
  const [a, b] = [before.document.root, after.document.root];
  if (before.format !== after.format || before.name !== after.name || JSON.stringify(before.trigger) !== JSON.stringify(after.trigger)) return false;
  if (JSON.stringify(shape(a)) !== JSON.stringify(shape(b))) return false;
  const others = nodesOf(b);
  return nodesOf(a).every((node, i) => {
    const other = others[i]!;
    if (without(node, []) === without(other, [])) return true;
    if (piece === 'picture') return node.type === 'image' && node.props.src === was && other.props.src === is && without(node, ['src']) === without(other, ['src']);
    // A longer title gets smaller type, so the size belongs to the words.
    const own = ['text', 'label', 'successMessage', 'fontSize'];
    return wordsOf(node).includes(was) && wordsOf(other).includes(is) && without(node, own) === without(other, own);
  });
}

export interface PopupPieceInput extends PopupAiInput { piece?: unknown; wish?: unknown; picture?: unknown }

/** One version with one piece changed: words from the model, or another picture, which asks the model nothing. */
export async function changePiece(orgId: string, installationId: string, raw: PopupPieceInput): Promise<{ version: PopupVersion; unchanged: boolean }> {
  const idea = readIdea(raw.idea);
  const wish = readWish(raw.wish);
  const task = await readTask(orgId, installationId, raw);
  const before = toVersion(idea, task);
  const piece = before.pieces.find((p) => p === raw.piece);
  if (!piece) throw new WebsiteError(400, 'This version has no such piece', 'invalid');

  let was: string; let is: string; let version: PopupVersion;
  if (piece === 'picture') {
    const picture = parseAddress(raw.picture, 'picture');
    if (!picture) throw new WebsiteError(400, 'Choose a picture', 'invalid');
    [was, is] = [task.picture!, picture];
    version = toVersion(idea, { ...task, picture });
  } else {
    was = idea[piece];
    const around = [idea.highlight, ...TEXT_PIECES.filter((p) => p !== piece).map((p) => idea[p])].filter(Boolean).join('\n');
    is = await rewrite(orgId, { ...task, brief: briefOf(task), piece, words: was, around, wish });
    version = toVersion({ ...idea, [piece]: is }, { ...task, changes: wish ? [...task.changes, `Only the ${PIECES[piece].name}: ${wish}`].slice(-MAX_CHANGES) : task.changes });
  }
  if (!onlyPieceChanged(before, version, piece, was, is)) throw new WebsiteError(422, 'More than this piece would have changed. Nothing was changed.', 'ai_rejected', ['more_than_the_piece']);
  logInfo('website popup ai piece', { organizationId: orgId, installationId, piece, unchanged: was === is });
  return { version, unchanged: was === is };
}

export interface RewriteInput { language?: unknown; piece?: unknown; words?: unknown; around?: unknown; wish?: unknown; useVoice?: unknown }

/** Other words for one component in the editor. Only the words come back; the design is neither sent here nor saved. */
export async function rewriteWords(orgId: string, installationId: string, raw: RewriteInput): Promise<{ words: string; unchanged: boolean }> {
  const language = languageOf(raw.language);
  const piece = (['heading', 'text', 'button'] as const).find((p) => p === raw.piece);
  if (!piece) throw new WebsiteError(400, 'Only a heading, a text or a button can be rewritten', 'invalid');
  const { max } = PIECES[piece];
  const words = typeof raw.words === 'string' ? raw.words.trim() : '';
  if (words.length < 1 || words.length > max) throw new WebsiteError(400, `The text must be 1-${max} characters`, 'invalid');
  if (typeof (raw.around ?? '') !== 'string') throw new WebsiteError(400, 'Invalid text', 'invalid');
  const around = ((raw.around ?? '') as string).slice(0, MAX_AROUND);
  const wish = readWish(raw.wish);
  refusePersonalData([words, around].join('\n'));
  const voice = await withEngageTenant(orgId, async (c) => {
    await loadInstallationOrigin(c, orgId, installationId);
    return raw.useVoice === true ? loadVoice(c, orgId, installationId) : [];
  });
  const next = await rewrite(orgId, { language, piece, words, around, brief: '', wish, voice });
  logInfo('website popup ai rewrite', { organizationId: orgId, installationId, piece });
  return { words: next, unchanged: next === words };
}
