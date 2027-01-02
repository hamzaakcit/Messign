import { readdirSync, readFileSync } from 'fs';
import { resolve } from 'path';
import type { ShopRecord } from '@/engage/settingsApi';
import { attentionText } from '@/engage/attentionText';
import { byDay, lastWords, recordWords, whoWords } from '@/engage/state/records';
import { otherAttention, sentenceOf } from '@/engage/state/words';
import { at, GOOD, NOW } from './helpers/shopState';

/** Every kind of entry in plain words (LW-09). */
const entry = (action: string, details: Record<string, unknown> = {}, over: Partial<ShopRecord> = {}): ShopRecord =>
  ({ seq: 1, at: at(31, 9, 12), action, details, who: { kind: 'you', name: null }, about: null, ...over });
const say = (action: string, details: Record<string, unknown> = {}, over: Partial<ShopRecord> = {}) => { const w = recordWords(entry(action, details, over), NOW); return [w.title, ...w.more]; };

const SERVER = resolve(__dirname, '../../../../server/src');
/** What the server can write: the codes in the log's own statements of the migrations, and the few that are written from code. */
function actions(): string[] {
  const out = new Set<string>();
  const logs = /'((?:alerts|allowlist|api_key|auth|budget_cap|campaign|channel_account|codes|copy_draft|customer|customers|journey|popup|push|rate_card|readiness|sending|settings|team|tenant|website)\.[a-z_]+)'/g;
  const dir = resolve(SERVER, 'migrations');
  for (const f of readdirSync(dir).filter((n) => /^\d{3}_engage.*\.sql$/.test(n))) {
    const text = readFileSync(resolve(dir, f), 'utf8');
    if (text.includes('audit_append')) for (const m of text.matchAll(logs)) out.add(m[1]!);
  }
  for (const f of ['engage/customerData.ts', 'engage/codes/codes.ts', 'engage/settings/team.ts']) for (const m of readFileSync(resolve(SERVER, f), 'utf8').matchAll(logs)) out.add(m[1]!);
  for (const m of readFileSync(resolve(SERVER, 'services/authService.ts'), 'utf8').matchAll(/recordEngageAuthEvent\([^;]*?'(auth\.[a-z_]+)'/g)) out.add(m[1]!);
  return [...out].sort();
}

it('every code the server can write has words of its own', () => {
  const all = actions();
  expect(all.length).toBeGreaterThan(50);
  for (const expected of ['codes.added', 'customer.exported', 'customer.erased', 'auth.signed_in', 'auth.account_locked', 'popup.live', 'tenant.created', 'team.invited', 'team.invited_again', 'team.joined', 'team.removed']) expect(all).toContain(expected);
  expect(all.filter((a) => say(a)[0] === 'Something was changed')).toEqual([]);
});
it('never shows a code, a bracket or an empty word, also when a name is gone or a detail is missing', () => {
  for (const a of actions()) {
    for (const about of [null, 'Welcome']) {
      const text = say(a, {}, { about }).join(' | ');
      expect(text, a).not.toMatch(/undefined|null|NaN|\[object|_|\{|“”/);
      expect(text, a).not.toContain(a);
    }
  }
});
it('something newer than this page is listed without a guess', () => {
  expect(say('wallet.opened')).toEqual(['Something was changed']);
});

describe('the sentences', () => {
  it('say who came, who went and what somebody may do', () => {
    expect(say('team.invited', { role: 'admin' }, { about: 'selin@shop.example' })).toEqual(['selin@shop.example was invited as an admin']);
    expect(say('team.invited_again', {}, { about: 'selin@shop.example' })).toEqual(['selin@shop.example got a new invitation', 'The link before it stopped working']);
    expect(say('team.invitation_taken_back')).toEqual(['An invitation was taken back']);
    expect(say('team.joined', { role: 'member' }, { about: 'Selin Ak' })).toEqual(['Selin Ak joined']);
    expect(say('team.role_changed', { role: 'member' }, { about: 'Selin Ak' })).toEqual(['Selin Ak is a member now']);
    expect(say('team.removed', {}, { about: 'Selin Ak' })).toEqual(['Selin Ak was removed from the team']);
    expect([whoWords({ kind: 'gone', name: 'Selin Ak' }), whoWords({ kind: 'gone', name: null })]).toEqual(['Selin Ak, no longer here', 'Somebody who left']);
  });
  it('say what a limit is now and what it was', () => {
    expect(say('budget_cap.set', { channel: 'email', monthly_cap_minor: 250_000, currency: 'TRY', was_minor: 100_000, was_currency: 'TRY' })).toEqual(['The monthly limit is 2,500 TL', 'Before it was 1,000 TL']);
    expect(say('budget_cap.set', { channel: 'email', monthly_cap_minor: 250_000, currency: 'TRY' })).toEqual(['The monthly limit is 2,500 TL']);
  });
  it('say each setting that changed at the same moment', () => {
    expect(say('settings.changed', { quiet_hours_start: { from: '21:00:00', to: '22:00:00' } })).toEqual(['The quiet hours start at 22:00']);
    expect(say('settings.changed', { quiet_hours_start: { from: null, to: '21:00:00' }, quiet_hours_end: { from: null, to: '09:00:00' } })).toEqual(['It is quiet from 21:00 to 09:00']);
    expect(say('settings.changed', { quiet_hours_start: { from: '21:00:00', to: null }, quiet_hours_end: { from: '09:00:00', to: null } })).toEqual(['The quiet hours were turned off']);
    expect(say('settings.changed', { frequency_cap_max: { from: 2, to: 1 }, timezone: { from: 'Europe/Istanbul', to: 'Europe/London' } })).toEqual(['Nobody gets more than 1 email, before it was 2', 'The time zone is London']);
    expect(say('settings.changed', { reply_to: { changed: true }, company: { changed: true } })).toEqual(['Where answers go was changed', 'The company details under your emails were changed']);
    expect(say('settings.changed', { sender_name: { from: null, to: 'Lilyana' } })).toEqual(['Your emails come from “Lilyana”']);
  });
  it('name the thing, or say that it is gone', () => {
    expect(say('popup.live', {}, { about: 'Sign up' })).toEqual(['The pop-up “Sign up” went live']);
    expect(say('popup.live')).toEqual(['A pop-up that is gone now went live']);
    expect(say('campaign.started', {}, { about: 'Gift guide', people: 2030 })).toEqual(['The campaign “Gift guide” was sent to 2,030 people']);
    expect(say('journey.version_activated', {}, { about: 'Basket reminder' })).toEqual(['The automation “Basket reminder” was turned on']);
    expect(say('push.planned', { at: at(1, 9, 0, 12) }, { about: 'Weekend' })).toEqual(['The notification “Weekend” was planned for tomorrow']);
    expect(say('website.live', { origin: 'https://www.shop.example' })).toEqual(['Visitors of www.shop.example see your pop-ups']);
    expect(say('alerts.turned_on', {}, { about: 'Zeynep Ak' })).toEqual(['Zeynep Ak gets an email when something breaks']);
    expect(say('codes.added', { codes: 300 }, { about: 'Spring' })).toEqual(['300 codes were added to “Spring”']);
    expect(say('customers.loaded', { kind: 'profiles', rows: 1240 })).toEqual(['A file with 1,240 people was added']);
    expect(say('auth.sign_in_failed', { attempts: 3 })).toEqual(['A wrong password', 'For the 3rd time in a row']);
    expect(say('channel_account.created', { channel: 'email', supersedes_id: 'x' })).toEqual(['Your sending address got a new key']);
  });
  it('say who did it', () => {
    expect((['you', 'person', 'gone', 'store', 'messign'] as const).map((kind) => whoWords({ kind, name: kind === 'person' ? 'Zeynep Ak' : null }))).toEqual(['You', 'Zeynep Ak', 'Somebody who left', 'Your store’s system', 'Messign']);
  });
  it('the row on the page has the last one in a line', () => {
    expect(lastWords(entry('sending.turned_off'), NOW)).toBe('Last: All emails were stopped. You, today');
    expect(lastWords(entry('sending.turned_off', {}, { at: at(3, 9), who: { kind: 'person', name: 'Zeynep Ak' } }), NOW)).toBe('Last: All emails were stopped. Zeynep Ak, 3 December');
  });
  it('one heading for each day', () => {
    const list = [at(31, 9), at(31, 8), at(30, 23, 59), at(2, 9)].map((t, i) => entry('sending.turned_on', {}, { seq: 9 - i, at: t }));
    expect(byDay(list, NOW).map((d) => [d.day, d.records.length])).toEqual([['Today', 2], ['Yesterday', 1], ['2 December', 1]]);
  });
});

describe('the limit as something that needs somebody', () => {
  const near = { code: 'limit_near', severity: 'warning' as const, since: null, data: { spentMinor: 80_000, capMinor: 100_000, currency: 'TRY', renewsOn: '2027-01-01' } };
  it('has words on the old page, and is not said twice on the new one', () => {
    expect(attentionText(near).detail).toBe('800 TL of 1,000 TL. At the limit no more emails go out until the next month.');
    expect(attentionText({ ...near, code: 'limit_reached' }).title).toBe('The monthly limit is reached');
    expect(otherAttention([near, { ...near, code: 'limit_reached' }])).toEqual([]);
  });
});
it('promises an email only to somebody who gets one', () => {
  expect(sentenceOf(GOOD, 0, NOW).text).toBe('I check this all day. If something breaks, I tell you here.');
  expect(sentenceOf(GOOD, 0, NOW, true).text).toBe('I check this all day. If something breaks, I tell you here and by email.');
});
