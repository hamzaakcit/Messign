import { describe, expect, it } from 'vitest';
import { containsPersonalData } from '../../engage/copy/personalData.js';
import { buildPushPrompt, readPushTexts } from '../../engage/website/pushAiDraft.js';

const BRIEF = 'Hafta sonu tüm kitaplarda %20 indirim var';
const text = (over: object = {}) => ({ name: 'Hafta sonu', title: 'Kitaplarda %20 indirim', body: 'Hafta sonu bütün kitaplar indirimde.', buttons: [], ...over });
const read = (...versions: object[]) => readPushTexts(JSON.stringify({ versions }), BRIEF);

describe('push texts from the AI (PX-06)', () => {
  it('builds a prompt without anything that looks like personal data', () => {
    const { system, user } = buildPushPrompt({ language: 'tr', brief: BRIEF, now: new Date('2026-12-26T10:00:00Z') });
    expect(user).toContain('Turkish');
    expect(user).toContain('Saturday, 26 December 2026');
    expect(user).toContain(BRIEF);
    expect(containsPersonalData(system + user)).toBe(false);
  });

  it('takes three versions, also inside a code fence', () => {
    const versions = [text(), text({ title: 'Kitap zamanı' }), text({ title: '%20 indirim', buttons: ['Romanlar', 'Çocuk', 'Üçüncü'] })];
    const r = readPushTexts(`\`\`\`json\n${JSON.stringify({ versions })}\n\`\`\``, BRIEF);
    expect(r).toMatchObject({ leftOut: 0, reasons: [] });
    expect(r.versions[2]!.buttons).toEqual(['Romanlar', 'Çocuk']); // a notification has room for two
  });

  it.each([
    ['an invented number', { title: '%50 indirim' }, 'number_not_in_brief'],
    ['an invented number on a button', { buttons: ['%50 indirim'] }, 'number_not_in_brief'],
    ['a web address', { body: 'https://shop.example.com' }, 'link_not_allowed'],
    ['markup', { title: 'Merhaba {{ad}}' }, 'markup_not_allowed'],
    ['no title', { title: '' }, 'output_not_valid'],
  ])('leaves out a version with %s and keeps the others', (_what, over, reason) => {
    const r = read(text(), text(over));
    expect(r.versions).toHaveLength(1);
    expect(r).toMatchObject({ leftOut: 1, reasons: [reason] });
  });

  it('does not offer the same text twice, and says so when nothing is usable', () => {
    expect(read(text(), text({ name: 'Other name' })).versions).toHaveLength(1);
    expect(readPushTexts('Sorry, I cannot do that.', BRIEF)).toEqual({ versions: [], leftOut: 0, reasons: ['output_not_valid'] });
  });
});
