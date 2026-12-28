import { describe, expect, it } from 'vitest';
import { parseApiKeyArgs } from '../../scripts/engageApiKeyArgs.js';

const ORG = '3891052d-4a83-4b0e-a949-7b4a72672a47';
const ID = 'de2913ca-8c33-474d-8921-a93ad13dbd49';

describe('engage:api-key arguments', () => {
  it('parses create (ingest by default, several scopes), list and revoke', () => {
    expect(parseApiKeyArgs(['create', '--org', ORG, '--name', ' Shop backend '])).toEqual({ action: 'create', org: ORG, name: 'Shop backend', scopes: ['ingest'] });
    expect(parseApiKeyArgs(['create', '--org', ORG, '--name', 'x', '--scope', 'ingest', '--scope', 'journeys:trigger', '--scope', 'ingest']))
      .toEqual({ action: 'create', org: ORG, name: 'x', scopes: ['ingest', 'journeys:trigger'] });
    expect(parseApiKeyArgs(['list', '--org', ORG])).toEqual({ action: 'list', org: ORG });
    expect(parseApiKeyArgs(['revoke', '--org', ORG, '--id', ID])).toEqual({ action: 'revoke', org: ORG, id: ID });
  });
  it.each([
    [[], /create, list or revoke/],
    [['delete', '--org', ORG], /create, list or revoke/],
    [['list'], /--org/],
    [['list', '--org', 'x'], /--org/],
    [['create', '--org', ORG], /--name/],
    [['create', '--org', ORG, '--name', '  '], /--name/],
    [['create', '--org', ORG, '--name', 'n'.repeat(101)], /--name/],
    [['create', '--org', ORG, '--name', 'x', '--scope', 'admin'], /--scope/],
    [['create', '--org', ORG, '--name', 'x', '--name', 'y'], /twice/],
    [['create', '--org', ORG, '--name'], /needs a value/],
    [['revoke', '--org', ORG], /--id/],
    [['revoke', '--org', ORG, '--id', 'mke_abcdefgh'], /--id/],
    [['list', '--org', ORG, '--id', ID], /Unknown option --id for list/],
    [['list', '--org', ORG, 'stray'], /Unexpected/],
  ])('rejects %j', (argv, re) => { expect(() => parseApiKeyArgs(argv as string[])).toThrow(re); });

  it('never repeats a key that was pasted by mistake', () => {
    const pasted = `mke_abcdefgh_${'k'.repeat(43)}`;
    for (const argv of [['revoke', '--org', ORG, pasted], ['revoke', '--org', ORG, '--id', pasted], ['revoke', '--org', pasted, '--id', ID], [pasted]]) {
      let message = '';
      try { parseApiKeyArgs(argv); } catch (err) { message = (err as Error).message; }
      expect(message).not.toBe('');
      expect(message).not.toContain(pasted);
    }
  });
});
