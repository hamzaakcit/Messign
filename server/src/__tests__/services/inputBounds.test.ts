import { describe, expect, it } from 'vitest';
import { classifyQuery } from '../../services/ai/queryClassifier.js';
import { MATCH_TEXT_MAX, textForMatching } from '../../services/ai/matchText.js';
import { stripReferenceImageUrlBlock } from '../../modules/marketing/prompts/instagramChannelSpec.js';
import { offerProductionGate } from '../../services/marketing/offerProductionGate.js';
import { validateProvisionInput } from '../../engage/bootstrap/provisionOrganization.js';
import { extractTextFromUploadUrl } from '../../services/pdfTextExtractor.js';

/** Text from a request must not be able to hold the server's only thread. Each call here once took many seconds. */
function quickly(run: () => unknown): void {
  const started = performance.now();
  run();
  expect(performance.now() - started).toBeLessThan(1_000);
}

describe('text matching stays quick on long input', () => {
  it('prepares a message: lower case, bounded, one character per run of whitespace', () => {
    expect(textForMatching('  What   IS\t our \n\n policy  ')).toBe('what is our\npolicy');
    expect(textForMatching('a'.repeat(MATCH_TEXT_MAX + 50))).toHaveLength(MATCH_TEXT_MAX);
  });

  it('classifies ordinary questions as before', () => {
    expect(classifyQuery('What does   churn   mean?').intent).toBe('knowledge');
    expect(classifyQuery('Show my   open tasks').intent).toBe('product');
  });

  it('classifies a message that is mostly spaces', () => {
    quickly(() => classifyQuery(`what is${' '.repeat(MATCH_TEXT_MAX)}x`));
  });

  it('reads a reference image block and survives an unfinished one', () => {
    const block = '[REFERENCE_IMAGE_URL]\n  https://example.com/a.png \n[/REFERENCE_IMAGE_URL]';
    expect(stripReferenceImageUrlBlock(`Make it warmer ${block}`).cleaned).toBe('Make it warmer');
    quickly(() => stripReferenceImageUrlBlock(`[REFERENCE_IMAGE_URL]${' '.repeat(5_000)}`));
    quickly(() => stripReferenceImageUrlBlock('[REFERENCE_IMAGE_URL]'.repeat(10_000)));
  });

  it('still asks for a claim on a discount, however long the number', () => {
    const sheet = { recipe: '', intent: 'Autumn sale 20 %', product: '', claim: '', claimId: '' };
    const gate = (intent: string) =>
      offerProductionGate({ sheet: { ...sheet, intent }, recipe: 'product_drop', row: null } as never);
    expect(gate(sheet.intent).some((e) => e.field === 'claim_id')).toBe(true);
    quickly(() => gate('1'.repeat(200_000)));
  });

  it('refuses an over-long admin email before matching it', () => {
    quickly(() => {
      expect(() => validateProvisionInput({
        name: 'Shop', slug: 'shop', adminFullName: 'Ada Admin', adminEmail: `a@${'.'.repeat(200_000)} x`,
      })).toThrow('adminEmail is invalid');
    });
  });
});

describe('stored files', () => {
  it('are read only from inside the uploads folder, not from a neighbour with the same prefix', async () => {
    await expect(extractTextFromUploadUrl('/uploads/../uploads-neighbour/notes.txt')).rejects.toThrow('Path traversal');
  });
});
