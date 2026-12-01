import { createElement, Fragment, type ReactNode } from 'react';

/**
 * Inline rich text for messages. A message never contains HTML. Its structure is data:
 * - a plain string;
 * - { code: "text" }: a literal span rendered as <code>;
 * - { codeSlot: "name" }: a span rendered as <code> whose text is supplied at render time (for example an operation's scope).
 * A translation keeps the same parts in the same order and changes only the strings.
 */
export type RichPart = string | { readonly code: string } | { readonly codeSlot: string };
export type RichText = readonly RichPart[];

/** Renders rich text as React nodes. A codeSlot without a supplied value throws, so a missing value cannot ship silently. */
export function renderRich(text: RichText, slots: Readonly<Record<string, string>> = {}): ReactNode {
  return createElement(
    Fragment,
    null,
    ...text.map((part, index) => {
      if (typeof part === 'string') return createElement(Fragment, { key: index }, part);
      if ('code' in part) return createElement('code', { key: index }, part.code);
      const value = slots[part.codeSlot];
      if (value === undefined) throw new Error(`Rich text slot "${part.codeSlot}" has no value.`);
      return createElement('code', { key: index }, value);
    }),
  );
}

/** The text of rich text without markup, for tests and for places that need a plain string. */
export function richPlainText(text: RichText, slots: Readonly<Record<string, string>> = {}): string {
  return text
    .map((part) => {
      if (typeof part === 'string') return part;
      if ('code' in part) return part.code;
      const value = slots[part.codeSlot];
      if (value === undefined) throw new Error(`Rich text slot "${part.codeSlot}" has no value.`);
      return value;
    })
    .join('');
}
