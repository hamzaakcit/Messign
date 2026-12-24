import type { CartPlay, Goal, OwnPlay, PlayOwner, RetentionPlay, Sector } from './sectors';

/** One message, as the channel that carries it would show it. */
export type Message =
  | { channel: 'email'; subject: string; headline: string; body: string; button: string }
  | { channel: 'whatsapp'; body: string; button: string }
  | { channel: 'push'; title: string; body: string; button: string }
  | { channel: 'popup'; format: 'modal' | 'slide'; coupon?: boolean; headline: string; body: string; button: string };

export type StepKind = 'start' | 'audience' | 'wait' | 'check' | 'send' | 'show' | 'limit' | 'result' | 'end';
type PlayText = {
  /** The tab's label. */
  name: string; title: string; text: string;
  steps: ReadonlyArray<readonly [StepKind, string]>;
  /** What has to be true before it works, and where it stops. */
  needs: readonly string[];
};
export type Play = PlayText & { message: Message };
/** An automation that works in every industry: `{wait}`, `{then}` and `{product}` and the message change with it. */
export type SharedPlay = PlayText & { by: Record<Sector, { wait?: string; then?: string; message: Message }> };

export type SolutionCopy = {
  notice: string;
  see: string; access: string; industryLabel: string; back: string; seeAlso: string; inbox: string;
  playbookSteps: string; needs: string; next: string; again: string; explore: Record<PlayOwner, string>;
  owners: Record<PlayOwner, string>;
  kinds: Record<StepKind, string>;
  pieces: Record<'email' | 'story' | 'popup', { name: string; owner: string; change: string }>;
  messageLabel: Record<Message['channel'], string>;
  windowAlt: string;
  /** What the sample store shows before and after a message. */
  scenes: Record<'cart' | 'ordered' | 'again', string>;
  sectors: Record<Sector, {
    name: string; product: string;
    /** The sample brand, in a sentence. */
    about: string;
    title: string; headline: string; lede: string;
    showcase: { title: string; text: string };
    playbook: { title: string; text: string };
    close: { title: string; text: string; experience: string };
    /** Leads from the overview to the page. */
    open: string;
  }>;
  goals: Record<Goal, {
    name: string; card: string; open: string;
    title: string; headline: string; lede: string;
    pathLabel: string; path: ReadonlyArray<{ label: string; text: string }>;
    story: { title: string; text: string; moments: ReadonlyArray<{ title: string; text: string }> };
    playbook: { title: string; text: string };
    close: { title: string; text: string; experience: string };
  }>;
  overview: {
    title: string; kicker: string; headline: string; lede: string;
    automations: string; example: string;
    goalsTitle: string; goalsText: string; teamTitle: string;
    team: Record<'engagement' | 'automation' | 'enterprise', string>;
    close: { title: string; text: string; experience: string };
  };
  plays: Record<CartPlay | RetentionPlay, SharedPlay>;
  own: Record<OwnPlay, Play>;
};
