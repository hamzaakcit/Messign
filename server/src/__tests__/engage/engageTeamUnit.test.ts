/** Invitations (LW-10), without a database: what the email says, what a link looks like, and that guessing links is slow. */
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { invitationEmail } from '../../engage/settings/invitationText.js';
import { passwordIsGood } from '../../engage/settings/passwordRules.js';
import { invitationHash, parsePersonName } from '../../engage/settings/team.js';
import { validatePassword } from '../../services/passwordService.js';
import { defaultPasswordPolicy } from '../../types/auth.js';

describe('the email with the link', () => {
  const base = { shop: 'Auréa Skin', by: 'Elif Demir', role: 'member' as const, email: 'selin@aureaskin.example', href: 'https://www.messign.com/join#abc' };
  it('says who asks, for what, what the person may do there, and that nothing happens without them', () => {
    const e = invitationEmail(base);
    expect(e.subject).toBe('Elif Demir invites you to Auréa Skin on Messign');
    expect(e.text).toBe(`Hello,

Elif Demir invites you to Auréa Skin
Auréa Skin makes its emails and pop-ups with Messign. As a member you prepare things, and an admin sends them. Choose a name and a password, and you are in.
Join Auréa Skin: https://www.messign.com/join#abc

Lucy, at Messign

The link is only for selin@aureaskin.example. It works once, for seven days. If you do not know Elif Demir, leave it: nothing happens.`);
    expect(e.html).toContain('href="https://www.messign.com/join#abc"');
    expect(invitationEmail({ ...base, role: 'admin' }).text).toContain('As an admin you can send, and change everything.');
  });
  it('without names it still reads like a sentence, and a name is text, never markup', () => {
    const plain = invitationEmail({ ...base, shop: null, by: null });
    expect(plain.subject).toBe('Somebody invites you to a shop on Messign');
    expect(plain.text).toContain('If you do not know this shop, leave it');
    const odd = invitationEmail({ ...base, by: '<img src=x>', shop: 'A & "B"' }).html;
    expect(odd).not.toContain('<img');
    expect(odd).toContain('A &amp; &quot;B&quot;');
  });
});

describe('a link and a name', () => {
  it('only what can be a link of ours is looked up, and never as it is', () => {
    expect(invitationHash('a'.repeat(43))).toMatch(/^[0-9a-f]{64}$/);
    for (const t of ['a'.repeat(42), 'a'.repeat(44), `${'a'.repeat(42)}=`, `${'a'.repeat(42)}\n`, '', null, undefined, 5, ['a'.repeat(43)]]) expect(invitationHash(t)).toBeNull();
  });
  it('keeps names of all kinds and refuses what is none', () => {
    for (const n of ['Ayşe Çağlar-O’Neill', 'Nguyễn Văn An', '李小龙', 'J. R. Kaya', 'Mehmet 2']) expect(parsePersonName(` ${n} `)).toBe(n);
    for (const n of ['x', '1234', '...', 'a@b', 'www.shop', 'http://x', 'a<b', 'a\u202Eb', null]) expect(() => parsePersonName(n)).toThrow('name must be');
  });
});

it('asks the same of a password as the place where it is changed later', async () => {
  const signs = [...defaultPasswordPolicy.specialCharsAllowed].map((c) => `Sakura2027${c}`);
  const all = [...signs, '', 'Sakur1!', 'Sakura1!', 'sakura2027!', 'SAKURA2027!', 'Sakura!!!', 'Sakura2027', 'Sakura2027ğ', 'Sakura2027~', `Sa1!${'x'.repeat(124)}`, `Sa1!${'x'.repeat(125)}`];
  for (const p of all) expect(passwordIsGood(p), p).toBe((await validatePassword(p, defaultPasswordPolicy)).isValid);
  expect(all.filter(passwordIsGood)).toHaveLength(signs.length + 2);
});

describe('guessing links', () => {
  let server: Server | undefined;
  afterEach(() => { server?.close(); delete process.env.ENGAGE_JOIN_RATE_LIMIT; vi.doUnmock('../../engage/settings/team.js'); vi.resetModules(); });
  it('stops after so many a minute from one address, for looking and for joining together, and no answer is kept anywhere', async () => {
    process.env.ENGAGE_JOIN_RATE_LIMIT = '4';
    vi.resetModules();
    const asked: string[] = [];
    vi.doMock('../../engage/settings/team.js', async (original) => {
      const real = await original<typeof import('../../engage/settings/team.js')>();
      const gone = (what: string) => async () => { asked.push(what); throw new real.TeamError('link_gone'); };
      return { ...real, invitationOf: gone('look'), join: gone('join') };
    });
    const { joinRouter } = await import('../../engage/joinRoutes.js');
    const app = express().use(express.json()).use('/join', joinRouter);
    await new Promise<void>((r) => { server = app.listen(0, '127.0.0.1', r); });
    const post = (path: string, i: number) => fetch(`http://127.0.0.1:${(server!.address() as AddressInfo).port}/join${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: String(i).padStart(43, 'a') }) });
    const answers = [];
    for (let i = 0; i < 6; i++) answers.push(await post(i % 2 ? '' : '/look', i));
    expect(answers.map((r) => r.status)).toEqual([404, 404, 404, 404, 429, 429]);
    expect(asked).toEqual(['look', 'join', 'look', 'join']);
    expect(answers.every((r) => r.headers.get('cache-control') === 'no-store')).toBe(true);
  });
});
