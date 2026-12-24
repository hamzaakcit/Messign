/** Five invented conversations. `person` marks one that a prepared answer should not touch. */
export const conversationIds = ['texture', 'routine', 'code', 'broken', 'health'] as const;
export type ConversationId = typeof conversationIds[number];
export type Channel = 'instagram' | 'facebook';
export type Kind = 'comment' | 'message';

export const conversations: Record<ConversationId, { channel: Channel; kind: Kind; person?: boolean }> = {
  texture: { channel: 'instagram', kind: 'comment' },
  routine: { channel: 'instagram', kind: 'message' },
  code: { channel: 'facebook', kind: 'comment' },
  broken: { channel: 'instagram', kind: 'comment', person: true },
  health: { channel: 'facebook', kind: 'message', person: true },
};

export type Status = 'waiting' | 'ready' | 'person';
export const inboxFilters = ['all', 'comment', 'message', 'waiting'] as const;
export type InboxFilter = typeof inboxFilters[number];
export const tones = ['short', 'warm'] as const;
export type Tone = typeof tones[number];

export const inFilter = (id: ConversationId, filter: InboxFilter, status: Status) =>
  filter === 'all' || (filter === 'waiting' ? status === 'waiting' : conversations[id].kind === filter);
