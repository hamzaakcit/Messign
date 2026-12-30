import type { Node } from '@craftjs/core';

/**
 * What a component starts with, given what the pop-up already has (PX-19, A1 and A2). A form built by hand saved
 * nothing, because every new button only closed the pop-up. Of two text fields only the last answer was kept, because
 * both were saved under the name "field".
 */

export const ANSWER_TYPES = new Set(['input_field', 'email_field', 'phone_field', 'checkbox', 'consent_checkbox', 'email_permission']);
const NAME_MAX = 64;

type Nodes = Record<string, Node>;
const typeOf = (node: Node): string => String((node.data.custom as { msType?: string } | undefined)?.msType ?? '');
const sends = (node: Node): boolean => typeOf(node) === 'button' && (node.data.props.action as { type?: unknown } | undefined)?.type === 'submit_form';

export function fieldNames(nodes: Nodes): Set<string> {
  return new Set(Object.values(nodes).map((n) => n.data.props.name).filter((name): name is string => typeof name === 'string'));
}

/** `field`, then `field_2`, `field_3` and so on. A copy of `field_2` is the next free one, not `field_2_2`. */
export function freeFieldName(wanted: string, taken: ReadonlySet<string>): string {
  if (!taken.has(wanted)) return wanted;
  const base = wanted.replace(/_\d+$/, '');
  for (let n = 2; ; n += 1) {
    const end = `_${n}`;
    const name = `${base.slice(0, NAME_MAX - end.length)}${end}`;
    if (!taken.has(name)) return name;
  }
}

export function startingProps(type: string, defaults: Record<string, unknown>, nodes: Nodes): Record<string, unknown> {
  if (typeof defaults.name === 'string') return { ...defaults, name: freeFieldName(defaults.name, fieldNames(nodes)) };
  if (type === 'button') {
    const all = Object.values(nodes);
    // The first button of a pop-up that asks something sends the answers. A second one ("No, thanks") closes it.
    if (all.some((n) => ANSWER_TYPES.has(typeOf(n)) || typeOf(n) === 'form') && !all.some(sends)) return { ...defaults, action: { type: 'submit_form' } };
  }
  return defaults;
}
