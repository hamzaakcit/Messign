/**
 * Knowledge-base .xlsx text extraction.
 *
 * Expected CSV strings below were captured independently with SheetJS
 * `sheet_to_csv` in a temporary install. The previous production ESM import of
 * `xlsx` did not expose `readFile`, so these fixtures are not a claim that the
 * old live extractor emitted the same text.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  extractTextFromAttachments,
  extractTextFromFile,
  extractTextFromUploadUrl,
  isXlsxExtractionLimitError,
  KNOWLEDGE_UPLOAD_MAX_BYTES,
  sanitizeLogText,
  XLSX_MAX_CELLS,
  XLSX_MAX_COLUMNS_PER_SHEET,
  XLSX_MAX_ENTRY_UNCOMPRESSED_BYTES,
  XLSX_MAX_OUTPUT_BYTES,
  XLSX_MAX_ROWS_PER_SHEET,
  XLSX_MAX_UNCOMPRESSED_BYTES,
  XlsxExtractionLimitError,
} from '../../services/pdfTextExtractor.js';

const require = createRequire(import.meta.url);
const AdmZip = require('adm-zip') as new (input?: string) => {
  addFile(entryName: string, content: Buffer): void;
  writeZip(target: string): void;
};

const fixtures = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/xlsx');
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../../../..');

let uploadDir = '';
let previousUploadDir: string | undefined;

function placeFixture(name: string): string {
  const dest = join(uploadDir, 'knowledge', 'files', name);
  copyFileSync(join(fixtures, name), dest);
  return dest;
}

beforeEach(() => {
  previousUploadDir = process.env.UPLOAD_DIR;
  uploadDir = mkdtempSync(join(tmpdir(), 'xlsx-uploads-'));
  process.env.UPLOAD_DIR = uploadDir;
  mkdirSync(join(uploadDir, 'knowledge', 'files'), { recursive: true });
});

afterEach(() => {
  if (previousUploadDir === undefined) delete process.env.UPLOAD_DIR;
  else process.env.UPLOAD_DIR = previousUploadDir;
  rmSync(uploadDir, { recursive: true, force: true });
});

describe('extractTextFromFile xlsx', () => {
  it('keeps the Sheet: header and reads every sheet in a multi-sheet workbook', async () => {
    const text = await extractTextFromFile(placeFixture('multi-sheet.xlsx'));
    expect(text).toBe('Sheet: Özet\nÜrün,Adet\nKitap,2\n\nSheet: Detay\nNot\nikinci sayfa');
  });

  it('preserves empty and sparse cells in CSV form', async () => {
    const text = await extractTextFromFile(placeFixture('sparse.xlsx'));
    expect(text).toBe('Sheet: Boşluk\nA,,C\n,,\n,B2,');
  });

  it('keeps Turkish characters in sheet names and cell values', async () => {
    const text = await extractTextFromFile(placeFixture('turkish.xlsx'));
    expect(text).toBe('Sheet: Türkçe\nŞehir,Açıklama\nİstanbul,Çiçekçi ğüşıöç ĞÜŞİÖÇ');
  });

  it('quotes commas, quotes, and line breaks the way sheet_to_csv did', async () => {
    const text = await extractTextFromFile(placeFixture('quoting.xlsx'));
    expect(text).toBe('Sheet: Alıntı\nalan,değer\nvirgül,"a,b"\ntırnak,"o ""dedi"""\nsatır,"bir\niki"');
  });

  it('emits the cached displayed value of a formula, not the formula text', async () => {
    const text = await extractTextFromFile(placeFixture('formula.xlsx'));
    expect(text).toBe('Sheet: Formül\nadet,fiyat,toplam\n3,10,30');
  });

  it('matches independent sheet_to_csv output for dates and formatted numbers', async () => {
    const text = await extractTextFromFile(placeFixture('formatted.xlsx'));
    expect(text).toBe(
      'Sheet: Biçim\ntarih,ondalik,para,yuzde,binlik\n2024-01-15,"1,234.50","₺1,234.50",12.50%,"1,000,000"\n1/15/24,1234.5,,,',
    );
  });

  it('reads a valid knowledge upload URL from the uploads root', async () => {
    placeFixture('multi-sheet.xlsx');
    const text = await extractTextFromUploadUrl('/uploads/knowledge/files/multi-sheet.xlsx');
    expect(text).toContain('Sheet: Özet');
  });

  it('returns an empty string for a malformed workbook and does not throw', async () => {
    await expect(extractTextFromFile(placeFixture('malformed.xlsx'))).resolves.toBe('');
  });

  it('rejects a sibling directory that only shares the uploads prefix', async () => {
    const sibling = `${uploadDir}-sibling`;
    mkdirSync(sibling, { recursive: true });
    const siblingFile = join(sibling, 'multi-sheet.xlsx');
    copyFileSync(join(fixtures, 'multi-sheet.xlsx'), siblingFile);
    try {
      await expect(extractTextFromFile(siblingFile)).resolves.toBe('');
    } finally {
      rmSync(sibling, { recursive: true, force: true });
    }
  });

  it('rejects upload-URL traversal outside the uploads root', async () => {
    await expect(extractTextFromUploadUrl('/uploads/../package.json')).rejects.toThrow(/Path traversal detected/);
  });

  it('rejects a symlink inside uploads that resolves outside the uploads root', async () => {
    const outsideDir = mkdtempSync(join(tmpdir(), 'xlsx-outside-'));
    const outsideFile = join(outsideDir, 'multi-sheet.xlsx');
    copyFileSync(join(fixtures, 'multi-sheet.xlsx'), outsideFile);
    const linkPath = join(uploadDir, 'knowledge', 'files', 'escape.xlsx');
    symlinkSync(outsideFile, linkPath);
    try {
      await expect(extractTextFromFile(linkPath)).resolves.toBe('');
    } finally {
      rmSync(outsideDir, { recursive: true, force: true });
    }
  });

  it('does not treat a repository fixture path as an allowed production read', async () => {
    await expect(extractTextFromFile(join(fixtures, 'multi-sheet.xlsx'))).resolves.toBe('');
  });

  it('strips control characters from log text', () => {
    expect(sanitizeLogText('ok\nforged\r\u0000line')).toBe('okforgedline');
  });

  it('does not write raw control characters when extraction logging includes a path', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      await extractTextFromFile(join(uploadDir, 'missing\nforged.xlsx'));
      const logged = warn.mock.calls.map((call) => call.map(String).join(' ')).join('\n');
      expect(logged).not.toMatch(/[\u0000-\u001F\u007F]/);
    } finally {
      warn.mockRestore();
    }
  });

  it('fails closed when a tiny workbook declares a far-away cell beyond the row and column caps', async () => {
    const filePath = placeFixture('far-cell.xlsx');
    expect(XLSX_MAX_ROWS_PER_SHEET).toBeLessThan(1_048_576);
    expect(XLSX_MAX_COLUMNS_PER_SHEET).toBeLessThan(16_384);
    expect(XLSX_MAX_CELLS).toBeLessThan(XLSX_MAX_ROWS_PER_SHEET * XLSX_MAX_COLUMNS_PER_SHEET);
    expect(XLSX_MAX_OUTPUT_BYTES).toBe(KNOWLEDGE_UPLOAD_MAX_BYTES);

    const started = Date.now();
    await expect(extractTextFromFile(filePath)).rejects.toSatisfy(isXlsxExtractionLimitError);
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it('rejects a small highly compressible workbook whose inflated zip exceeds the entry budget', async () => {
    const bombPath = join(uploadDir, 'knowledge', 'files', 'bomb.xlsx');
    copyFileSync(join(fixtures, 'multi-sheet.xlsx'), bombPath);
    const zip = new AdmZip(bombPath);
    zip.addFile('xl/worksheets/bomb.xml', Buffer.alloc(XLSX_MAX_ENTRY_UNCOMPRESSED_BYTES + 1, 0x41));
    zip.writeZip(bombPath);
    const compressed = readFileSync(bombPath);
    expect(compressed.length).toBeLessThan(2 * 1024 * 1024);
    expect(XLSX_MAX_UNCOMPRESSED_BYTES).toBeGreaterThan(XLSX_MAX_ENTRY_UNCOMPRESSED_BYTES);

    await expect(extractTextFromFile(bombPath)).rejects.toBeInstanceOf(XlsxExtractionLimitError);
  });

  it('counts the output budget in UTF-8 bytes and does not return a partial workbook', async () => {
    const ExcelJS = (await import('exceljs')).default;
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Bytes');
    const chunk = 'ğ'.repeat(20_000);
    for (let row = 1; row <= 1_400; row += 1) {
      sheet.getCell(row, 1).value = chunk;
    }
    const filePath = join(uploadDir, 'knowledge', 'files', 'output-budget.xlsx');
    await workbook.xlsx.writeFile(filePath);

    await expect(extractTextFromFile(filePath)).rejects.toMatchObject({
      name: 'XlsxExtractionLimitError',
      limit: 'output-bytes',
    });
    await expect(extractTextFromAttachments([
      { url: '/uploads/knowledge/files/output-budget.xlsx', fileName: 'output-budget.xlsx' },
    ])).rejects.toBeInstanceOf(XlsxExtractionLimitError);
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
