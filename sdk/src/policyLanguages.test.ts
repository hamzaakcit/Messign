import { describe, expect, it } from 'vitest';
import { joinPolicyText, policyTextFor, splitPolicyText } from './policyLanguages.js';

describe('a policy text in two languages', () => {
  const both = joinPolicyText({ tr: 'Türkçe.\n\nİkinci paragraf.', en: ' English. ' });

  it('keeps every word of both, and gives each language its own', () => {
    expect(both).toBe('[tr]\nTürkçe.\n\nİkinci paragraf.\n\n[en]\nEnglish.');
    expect(splitPolicyText(both)).toEqual({ tr: 'Türkçe.\n\nİkinci paragraf.', en: 'English.' });
    expect(policyTextFor(both, 'en')).toEqual({ text: 'English.', lang: 'en' });
    expect(splitPolicyText(both.replace(/\n/g, '\r\n'))?.en).toBe('English.');
  });

  it('shows the language there is when the other one is missing', () => {
    expect(policyTextFor('[tr]\nTürkçe.', 'en')).toEqual({ text: 'Türkçe.', lang: 'tr' });
    expect(policyTextFor(joinPolicyText({ tr: '', en: 'English.' }), 'tr')).toEqual({ text: 'English.', lang: 'en' });
  });

  it('reads an unfinished draft back as it was written', () => {
    expect(splitPolicyText(joinPolicyText({ tr: '', en: 'English.' }))).toEqual({ tr: '', en: 'English.' });
    expect(splitPolicyText(joinPolicyText({ tr: '', en: '' }))).toEqual({ tr: '', en: '' });
  });

  it.each([
    ['no marks', 'Türkçe.\n\nEnglish.'],
    ['text before the first mark', 'Read this.\n[en]\nEnglish.'],
    ['a mark inside a sentence', 'See [en] below.'],
    ['a language twice', '[en]\nOne.\n[en]\nTwo.'],
    ['an unknown language', '[de]\nDeutsch.'],
  ])('shows the text unchanged with %s', (_, text) => {
    expect(splitPolicyText(text)).toBeNull();
    expect(policyTextFor(text, 'en')).toEqual({ text, lang: null });
  });
});
