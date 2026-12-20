/**
 * Knowledge-base .xlsx text extraction.
 *
 * Expected CSV strings below were captured independently with SheetJS
 * `sheet_to_csv` in a temporary install. The previous production ESM import of
 * `xlsx` did not expose `readFile`, so these fixtures are not a claim that the
 * old live extractor emitted the same text.
 */
import { describe, expect, it } from 'vitest';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  extractTextFromFile,
  KNOWLEDGE_UPLOAD_MAX_BYTES,
  XLSX_MAX_CELLS,
  XLSX_MAX_COLUMNS_PER_SHEET,
  XLSX_MAX_OUTPUT_CHARS,
  XLSX_MAX_ROWS_PER_SHEET,
} from '../../services/pdfTextExtractor.js';

const fixtures = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/xlsx');
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../../../..');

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

  it('matches independent sheet_to_csv output for dates and formatted numbers', async () => {
    const text = await extractTextFromFile(join(fixtures, 'formatted.xlsx'));
    expect(text).toBe(
      'Sheet: Biçim\ntarih,ondalik,para,yuzde,binlik\n2024-01-15,"1,234.50","₺1,234.50",12.50%,"1,000,000"\n1/15/24,1234.5,,,',
    );
  });

  it('returns an empty string for a malformed workbook and does not throw', async () => {
    await expect(extractTextFromFile(join(fixtures, 'malformed.xlsx'))).resolves.toBe('');
  });

  it('returns an empty string when the workbook path leaves the allowed roots', async () => {
    const outsideDir = mkdtempSync(join(tmpdir(), 'xlsx-outside-'));
    const outsidePath = join(outsideDir, 'multi-sheet.xlsx');
    copyFileSync(join(fixtures, 'multi-sheet.xlsx'), outsidePath);
    try {
      await expect(extractTextFromFile(outsidePath)).resolves.toBe('');
    } finally {
      rmSync(outsideDir, { recursive: true, force: true });
    }
  });

  it('keeps extraction bounded when a tiny workbook declares a far-away cell', async () => {
    const filePath = join(fixtures, 'far-cell.xlsx');
    expect(statSync(filePath).size).toBeLessThan(20_000);
    expect(XLSX_MAX_ROWS_PER_SHEET).toBeLessThan(1_048_576);
    expect(XLSX_MAX_COLUMNS_PER_SHEET).toBeLessThan(16_384);
    expect(XLSX_MAX_CELLS).toBeLessThan(XLSX_MAX_ROWS_PER_SHEET * XLSX_MAX_COLUMNS_PER_SHEET);
    expect(XLSX_MAX_OUTPUT_CHARS).toBe(KNOWLEDGE_UPLOAD_MAX_BYTES);

    const started = Date.now();
    const text = await extractTextFromFile(filePath);
    expect(Date.now() - started).toBeLessThan(2_000);
    expect(text.length).toBeLessThanOrEqual(XLSX_MAX_OUTPUT_CHARS);
    expect(text.split('\n').length).toBeLessThanOrEqual(XLSX_MAX_ROWS_PER_SHEET + 2);
    expect(text).toContain('yakin');
    expect(text).not.toContain('uzak-hucre');
  });

  it('does not import the retired xlsx package', () => {
    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../services/pdfTextExtractor.ts'), 'utf8');
    expect(source).not.toMatch(/['"]xlsx['"]/);
    expect(source).toMatch(/exceljs/);
  });

  it('overrides unzipper only on the ExcelJS dependency path', () => {
    const rootPackage = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8')) as {
      overrides?: { unzipper?: string };
    };
    const lock = JSON.parse(readFileSync(join(repoRoot, 'package-lock.json'), 'utf8')) as {
      packages: Record<string, { version?: string; dependencies?: Record<string, string> }>;
    };
    expect(rootPackage.overrides?.unzipper).toBe('0.12.5');

    const unzipperNodes = Object.keys(lock.packages).filter((name) => name === 'node_modules/unzipper' || name.endsWith('/node_modules/unzipper'));
    expect(unzipperNodes).toEqual(['node_modules/unzipper']);
    expect(lock.packages['node_modules/unzipper']?.version).toBe('0.12.5');

    const dependents = Object.entries(lock.packages)
      .filter(([, pkg]) => pkg.dependencies?.unzipper)
      .map(([name, pkg]) => [name, pkg.dependencies?.unzipper]);
    expect(dependents).toEqual([['node_modules/exceljs', '^0.10.11']]);
  });
});
