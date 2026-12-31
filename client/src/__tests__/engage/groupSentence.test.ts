import { amounts, nameOf, ruleOf, sentenceOf, START, TIMES, WHEN, type Rule } from '@/engage/groups/sentence';

/** One sentence is one rule, there and back (LW-05). */
describe('a group as a sentence', () => {
  it('says what the server counts', () => {
    expect(ruleOf(START)).toEqual({ all: [{ field: 'orders.count', op: 'gte', value: 2 }, { field: 'orders.count_90d', op: 'eq', value: 0 }] });
    expect(ruleOf({ times: '1', when: 'any', spent: 0 })).toEqual({ field: 'orders.count', op: 'gte', value: 1 });
    expect(ruleOf({ times: '5', when: '365', spent: 2500 })).toEqual({ all: [{ field: 'orders.count_365d', op: 'gte', value: 5 }, { field: 'orders.total_spent', op: 'gt', value: 2500 }] });
    // Somebody who never bought anything has no time and no amount.
    expect(ruleOf({ times: '0', when: '-90', spent: 5000 })).toEqual({ field: 'orders.count', op: 'eq', value: 0 });
  });

  it('reads every sentence back, also with the names in the order the database keeps them', () => {
    const turned = (r: Rule): Rule => ('all' in r ? { all: r.all.map(turned) } : 'field' in r ? { value: r.value, op: r.op, field: r.field } : r);
    for (const { id: times } of TIMES) for (const { id: when } of WHEN) for (const spent of [0, 1000, 1234.5]) {
      const said = { times, when, spent };
      const back = sentenceOf(turned(ruleOf(said)))!;
      expect(ruleOf(back)).toEqual(ruleOf(said));
      if (times !== '0') expect(back).toEqual(said);
    }
  });

  it('does not pretend to say a rule that means something else', () => {
    const others: Rule[] = [
      { field: 'attributes.city', op: 'eq', value: 'İzmir' },
      { field: 'orders.count', op: 'gte', value: 3 },
      { all: [{ field: 'orders.count', op: 'gte', value: 2 }] },
      { any: [{ field: 'orders.count', op: 'gte', value: 2 }, { field: 'orders.count_90d', op: 'eq', value: 0 }] },
      { all: [{ field: 'orders.count', op: 'gte', value: 2 }, { field: 'orders.count_90d', op: 'eq', value: 0 }, { field: 'consent.email', op: 'eq', value: 'granted' }] },
      { all: [{ field: 'orders.count', op: 'gte', value: 2 }, { field: 'orders.total_spent', op: 'lt', value: 1000 }] },
    ];
    for (const rule of others) expect(sentenceOf(rule)).toBeNull();
  });

  it('names a group like the sentence, and offers amounts that fit the currency', () => {
    expect(nameOf(START, 'TRY')).toBe('Bought twice or more but not in the last 3 months');
    expect(nameOf({ times: '1', when: 'any', spent: 0 }, 'TRY')).toBe('Bought something');
    expect(nameOf({ times: '5', when: '180', spent: 2500 }, 'TRY')).toBe('Bought five times or more in the last 6 months, spent more than 2,500 TL');
    expect(nameOf({ times: '0', when: '180', spent: 2500 }, 'TRY')).toBe('Never bought anything');
    expect(amounts('TRY', 0)).toEqual([1000, 2500, 5000, 10_000]);
    expect(amounts('EUR', 0)).toEqual([50, 100, 250, 500]);
    expect(amounts('TRY', 1200)).toEqual([1000, 1200, 2500, 5000, 10_000]);
  });
});
