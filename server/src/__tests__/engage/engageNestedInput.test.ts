import { describe, expect, it } from 'vitest';
import { validateDefinition } from '../../engage/journeys/definition.js';
import { validateSegmentDefinition } from '../../engage/segments/definition.js';
import { validatePopupDesign } from '../../engage/website/popupSchema.js';

/**
 * Limits that are checked before zod reads a nested input (WP-31f, engage/nestedInput.ts). A wrong tree that zod reads
 * gives "Invalid input" or one issue per wrong leaf, and costs memory for each: the depth and size messages below come
 * only from the check that runs first. The HTTP routes are in engageNestedInput.integration.test.ts.
 */
const DEEP = 'conditions may nest at most 4 levels';
const MB = 1024 * 1024;
const leaf = { field: 'attributes.city', op: 'exists' };
const times = <T,>(n: number, value: T): T[] => Array.from({ length: n }, () => value);

/** A condition that is `levels` deep. */
function nested(levels: number, key: 'all' | 'any' | 'not', bottom: unknown = leaf): unknown {
  let c = bottom;
  for (let i = 1; i < levels; i++) c = key === 'not' ? { not: c } : { [key]: [c] };
  return c;
}
/** Ten per level down to `levels`, the most a condition can hold at four. */
const full = (levels: number, bottom: unknown): unknown => (levels === 1 ? bottom : { all: times(10, full(levels - 1, bottom)) });
/** About 1 MB of nested `not`, as it arrives: parsed JSON. Before this check it overflowed the stack. */
const notChain = (): unknown => {
  const n = Math.floor(MB / 8);
  return JSON.parse(`${'{"not":'.repeat(n)}{}${'}'.repeat(n)}`);
};

const segmentErrors = (where: unknown) => { const r = validateSegmentDefinition({ where }); return r.ok ? [] : r.errors; };
const exit = { id: 'e', type: 'exit' };
const branch = (...when: unknown[]) => ({ id: 'b', type: 'branch', branches: when.map((w) => ({ when: w, next: 'e' })), otherwise: 'e' });
const journey = (steps: unknown[], patch: Record<string, unknown> = {}) => ({ trigger: { type: 'api' }, steps: [...steps, exit], ...patch });
const journeyErrors = (input: unknown) => { const r = validateDefinition(input); return r.ok ? [] : r.errors; };

/** Every place where a journey holds a condition, with the path of its issues. */
const SLOTS: Array<[string, (c: unknown) => unknown]> = [
  ['trigger.filter', (c) => journey([], { trigger: { type: 'event', event: 'cart_updated', filter: c } })],
  ['exit_when[0].filter', (c) => journey([], { exit_when: [{ event: 'order_completed', filter: c }] })],
  ['steps[0].filter', (c) => journey([{ id: 'w', type: 'wait_until', event: 'order_completed', filter: c, timeout_minutes: 5, on_timeout: 'next' }])],
  ['steps[0].branches[0].when', (c) => journey([branch(c)])],
];

describe('segment conditions', () => {
  it.each(['all', 'any', 'not'] as const)('four levels of %s are accepted, the fifth is refused', (key) => {
    expect(segmentErrors(nested(4, key))).toEqual([]);
    const step = key === 'not' ? '.not' : `.${key}[0]`;
    expect(segmentErrors(nested(5, key))).toEqual([{ path: `where${step.repeat(4)}`, message: DEEP }]);
  });

  it('a 1 MB chain and a 1 MB tree of wrong leaves get one message', () => {
    expect(segmentErrors(notChain())).toEqual([{ path: `where${'.not'.repeat(4)}`, message: DEEP }]);
    const tree = { all: times(2, full(6, {})) };
    expect(JSON.stringify(tree).length).toBeGreaterThan(0.7 * MB);
    expect(segmentErrors(tree)).toEqual([{ path: `where${'.all[0]'.repeat(4)}`, message: DEEP }]);
  });

  it('the first place that is too deep is named, whichever key leads there', () => {
    expect(segmentErrors({ any: [leaf, { all: [leaf, nested(4, 'not')] }] }))
      .toEqual([{ path: 'where.any[1].all[1].not.not', message: DEEP }]);
  });

  it('as many nodes as the limits allow are accepted', () => {
    expect(segmentErrors(full(4, leaf))).toEqual([]);
  });

  it('more nodes than that can only be wrong, and are not read', () => {
    // all + any + not in one node: zod would read all three trees
    const three = (levels: number): unknown => (levels === 1 ? leaf : { all: times(10, three(levels - 1)), any: times(10, three(levels - 1)) });
    expect(segmentErrors(three(3))[0]).toEqual({ path: 'where.all[0]', message: "Unrecognized key(s) in object: 'any'" });
    expect(segmentErrors(three(4))).toEqual([{ path: 'where', message: 'Invalid input' }]);
  });

  it('a list over its limit is still refused for its length, with whatever it holds left unread', () => {
    expect(segmentErrors({ all: times(11, nested(9, 'not')) })).toEqual([{ path: 'where.all', message: 'Array must contain at most 10 element(s)' }]);
  });
});

describe('journey conditions', () => {
  it.each(SLOTS)('%s: four levels are accepted, the fifth is refused', (path, put) => {
    expect(journeyErrors(put(nested(4, 'not')))).toEqual([]);
    expect(journeyErrors(put(nested(5, 'not')))).toEqual([{ path: `${path}${'.not'.repeat(4)}`, message: DEEP }]);
  });

  it.each(SLOTS)('%s: a 1 MB chain gets one message', (path, put) => {
    expect(journeyErrors(put(notChain()))).toEqual([{ path: `${path}${'.not'.repeat(4)}`, message: DEEP }]);
  });

  it('one too deep condition is the only answer, also beside other mistakes', () => {
    expect(journeyErrors(journey([branch(leaf, nested(5, 'all'))], { re_entry: 'often' })))
      .toEqual([{ path: `steps[0].branches[1].when${'.all[0]'.repeat(4)}`, message: DEEP }]);
  });

  it('a few wrong conditions are reported with the rest of what is wrong, as before', () => {
    const wrong = { field: 'city', op: 'exists' };
    expect(journeyErrors(journey([branch(wrong, wrong)], { re_entry: 'often' })).map((e) => e.path)).toEqual([
      're_entry', 'steps[0].branches[0].when.field', 'steps[0].branches[1].when.field',
    ]);
  });

  it('more wrong than one condition can hold: the rest is not read, and only the conditions are reported', () => {
    const wrong = full(4, {});
    const steps = times(49, 0).map((_, i) => ({ ...branch(...times(10, wrong)), id: `b${i}` }));
    // one such condition is as much as one can hold; the second is the last that is read
    expect(journeyErrors(journey(steps, { re_entry: 'often' }))).toEqual([
      { path: 'steps[0].branches[0].when', message: 'Invalid input' },
      { path: 'steps[0].branches[1].when', message: 'Invalid input' },
    ]);
  });

  it('many correct conditions are accepted', () => {
    const steps = times(20, 0).map((_, i) => ({ ...branch(...times(10, full(3, leaf))), id: `b${i}`, otherwise: i === 19 ? 'e' : `b${i + 1}`,
      branches: times(10, { when: full(3, leaf), next: i === 19 ? 'e' : `b${i + 1}` }) }));
    expect(journeyErrors(journey(steps))).toEqual([]);
  });

  it('lists over their limits are still refused for their length', () => {
    const deep = nested(9, 'not');
    expect(journeyErrors(journey([branch(...times(11, deep))]))).toEqual([{ path: 'steps[0].branches', message: 'Array must contain at most 10 element(s)' }]);
    expect(journeyErrors(journey([], { exit_when: times(11, { event: 'x', filter: deep }) })))
      .toEqual([{ path: 'exit_when', message: 'Array must contain at most 10 element(s)' }]);
    expect(journeyErrors(journey(times(50, branch(deep))))).toEqual([{ path: 'steps', message: 'Array must contain at most 50 element(s)' }]);
  });
});

describe('pop-up component trees', () => {
  const text = (id: string) => ({ id, type: 'text', props: { text: 'x' } });
  const box = (id: string, children: unknown[]) => ({ id, type: 'container', props: {}, children });
  const design = (root: unknown) => ({ schemaVersion: 'popup-v1', root });
  const errors = (root: unknown) => { const r = validatePopupDesign(design(root)); return r.ok ? [] : r.errors; };
  const deepBox = (levels: number) => { let n: unknown = text('leaf'); for (let i = 1; i < levels; i++) n = box(`c${i}`, [n]); return n; };
  /** `n` components: the root, containers of thirty, and texts in them. */
  const components = (n: number) => {
    let left = n - 1, id = 0;
    const boxes: unknown[] = [];
    while (left > 0) {
      const inside = Math.min(30, left - 1);
      boxes.push(box(`b${id}`, times(inside, 0).map((_, i) => text(`t${id}-${i}`))));
      id += 1; left -= inside + 1;
    }
    return box('root', boxes);
  };

  it('ten levels are accepted, the eleventh is refused with one message', () => {
    expect(errors(deepBox(10))).toEqual([]);
    expect(errors(deepBox(11))).toEqual([{ path: `root${'.children[0]'.repeat(10)}`, message: 'components may nest at most 10 levels' }]);
  });

  it('300 components are accepted, the 301st is refused with one message', () => {
    expect(errors(components(300))).toEqual([]);
    expect(errors(components(301))).toEqual([{ path: expect.stringMatching(/^root\.children\[9\]/), message: 'a campaign may have at most 300 components' }]);
  });

  it('a 1 MB chain of containers gets one message', () => {
    const open = '{"id":"c","type":"container","props":{},"children":[';
    const n = Math.floor(MB / (open.length + 2));
    expect(errors(JSON.parse(`${open.repeat(n)}${']}'.repeat(n)}`)))
      .toEqual([{ path: `root${'.children[0]'.repeat(10)}`, message: 'components may nest at most 10 levels' }]);
  });

  it('1 MB of wrong components inside the depth limit gets one message', () => {
    const wide = box('root', times(30, box('a', times(30, box('b', times(30, box('c', times(12, {}))))))));
    expect(JSON.stringify(wide).length).toBeGreaterThan(MB);
    expect(errors(wide)).toEqual([{ path: expect.any(String), message: 'a campaign may have at most 300 components' }]);
  });

  it('a list over its limit is still refused for its length', () => {
    expect(errors(box('root', times(31, deepBox(20))))).toEqual([{ path: 'root.children', message: 'Array must contain at most 30 element(s)' }]);
  });
});
