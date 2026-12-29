/**
 * A look at nested input (segment and journey conditions, pop-up components) before zod reads it (WP-31f). Pure.
 *
 * zod reads a whole tree before a depth rule is reached, and keeps an issue for every wrong thing in it: a request of
 * under 1 MB took more than 1 GB of memory. So the limits are checked on what was sent, first. A check looks only where
 * zod would look (no element of an over-long list, which zod refuses unread) and stops at the limit, so a deep tree
 * costs nothing.
 */

export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** The elements zod would read of a list with at most `max` of them. */
export const listOf = (v: unknown, max: number): unknown[] => (Array.isArray(v) && v.length <= max ? v : []);

export const MAX_CONDITION_DEPTH = 4;
export const MAX_CONDITION_LIST = 10;
export const MAX_IN_VALUES = 50;
/** As many nodes as the two limits above leave room for. More needs `all`, `any` or `not` in one node, which is never valid. */
export const MAX_CONDITION_NODES = 1 + 10 + 10 * 10 + 10 * 10 * 10;
export const TOO_DEEP = `conditions may nest at most ${MAX_CONDITION_DEPTH} levels`;

export interface ConditionSize {
  /** Where it first nests too deeply, as `.all[0].not`; null when it does not. Counting stops there. */
  tooDeep: string | null;
  nodes: number;
  /** Everything zod would read: the nodes, the values of `in` lists and what stands where a node should. */
  size: number;
}

export function measureCondition(condition: unknown): ConditionSize {
  const found = { nodes: 0, size: 0 };
  const walk = (node: unknown, depth: number): string | null => {
    if (node === undefined) return null;
    found.size += 1;
    if (!isObject(node)) return null;
    if (depth > MAX_CONDITION_DEPTH) return '';
    found.nodes += 1;
    found.size += listOf(node.value, MAX_IN_VALUES).length;
    for (const key of ['all', 'any'] as const) {
      const list = listOf(node[key], MAX_CONDITION_LIST);
      for (let i = 0; i < list.length; i++) {
        const below = walk(list[i], depth + 1);
        if (below !== null) return `.${key}[${i}]${below}`;
      }
    }
    const below = walk(node.not, depth + 1);
    return below === null ? null : `.not${below}`;
  };
  return { tooDeep: walk(condition, 1), ...found };
}
