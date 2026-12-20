/**
 * Knowledge-base .xlsx text extraction. Expected strings are the SheetJS
 * `sheet_to_csv` contract previously used by extractXlsx(): `Sheet: <name>`
 * headers, CSV quoting, and cached formula results.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractTextFromFile } from '../../services/pdfTextExtractor.js';

const fixtures = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/xlsx');

describe('extractTextFromFile xlsx', () => {
  it('keeps the Sheet: header and reads every sheet in a multi-sheet workbook', async () => {
    const text = await extractTextFromFile(join(fixtures, 'multi-sheet.xlsx'));
    expect(text).toBe('Sheet: Özet\nÜrün,Adet\nKitap,2\n\nSheet: Detay\nNot\nikinci sayfa');
  });

  it('preserves empty and sparse cells in CSV form', async () => {
    const text = await extractTextFromFile(join(fixtures, 'sparse.xlsx'));
    expect(text).toBe('Sheet: Boşluk\nA,,C\n,,\n,B2,');
  });

  it('keeps Turkish characters in sheet names and cell values', async () => {
    const text = await extractTextFromFile(join(fixtures, 'turkish.xlsx'));
    expect(text).toBe('Sheet: Türkçe\nŞehir,Açıklama\nİstanbul,Çiçekçi ğüşıöç ĞÜŞİÖÇ');
  });

  it('quotes commas, quotes, and line breaks the way sheet_to_csv did', async () => {
    const text = await extractTextFromFile(join(fixtures, 'quoting.xlsx'));
    expect(text).toBe('Sheet: Alıntı\nalan,değer\nvirgül,"a,b"\ntırnak,"o ""dedi"""\nsatır,"bir\niki"');
  });

  it('emits the cached displayed value of a formula, not the formula text', async () => {
    const text = await extractTextFromFile(join(fixtures, 'formula.xlsx'));
    expect(text).toBe('Sheet: Formül\nadet,fiyat,toplam\n3,10,30');
  });

  it('returns an empty string for a malformed workbook and does not throw', async () => {
    await expect(extractTextFromFile(join(fixtures, 'malformed.xlsx'))).resolves.toBe('');
  });

  it('does not import the retired xlsx package', () => {
    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../services/pdfTextExtractor.ts'), 'utf8');
    expect(source).not.toMatch(/['"]xlsx['"]/);
    expect(source).toMatch(/exceljs/);
  });
});
