/** The load scripts (WP-32) write a hundred thousand customers: they must refuse every database that is not a local one made for it. */
import { describe, expect, it } from 'vitest';
import { isLoadDatabase } from '../../scripts/engageLoadShared.js';

describe('the load scripts\' database guard', () => {
  it.each(['postgresql://me@127.0.0.1:5432/messign_load', 'postgres://me:pw@[::1]/bench_2'])('takes %s', (url) => expect(isLoadDatabase(url)).toBe(true));
  it.each([
    '', 'nonsense', '/messign_load',
    'postgresql://me@db.example.com/messign_load', 'postgresql://me@localhost.example.com/messign_load', 'postgresql://me@localhost/messign_load',
    'postgresql://me@127.0.0.1/messign', 'postgresql://me@127.0.0.1/', 'postgresql://me@127.0.0.1/messign_load/other',
    'postgresql://me@127.0.0.1/messign_load?host=db.example.com', 'http://127.0.0.1/messign_load',
  ])('refuses %s', (url) => expect(isLoadDatabase(url)).toBe(false));
});
