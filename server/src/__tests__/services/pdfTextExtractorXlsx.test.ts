import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import ExcelJS from 'exceljs';
import { mkdtemp, mkdir, writeFile, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join, relative, resolve } from 'path';
import { extractTextFromFile, isExtractable } from '../../services/pdfTextExtractor.js';

describe('pdfTextExtractor xlsx (ExcelJS)', () => {
  let dir: string;

  beforeAll(async () => {
    // extractXlsx only accepts paths under the real uploads root (every
    // production caller's files live there); fixtures must too, not under
    // the OS temp dir, so this exercises the same boundary production uses.
    const uploadsRoot = resolve(process.cwd(), 'uploads');
    await mkdir(uploadsRoot, { recursive: true });
    dir = await mkdtemp(join(uploadsRoot, 'xlsx-extractor-'));
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  async function writeWorkbook(name: string, build: (wb: ExcelJS.Workbook) => void): Promise<string> {
    const wb = new ExcelJS.Workbook();
    build(wb);
    const filePath = join(dir, name);
    await wb.xlsx.writeFile(filePath);
    return filePath;
  }

  it('is still registered as an extractable extension', () => {
    expect(isExtractable('report.xlsx')).toBe(true);
    expect(isExtractable('legacy.xls')).toBe(false);
  });

  it('extracts an ordinary multi-sheet workbook as CSV-per-sheet text', async () => {
    const filePath = await writeWorkbook('multi-sheet.xlsx', (wb) => {
      const s1 = wb.addWorksheet('Customers');
      s1.addRow(['Name', 'Age', 'Active']);
      s1.addRow(['Ada Lovelace', 36, true]);
      const s2 = wb.addWorksheet('Orders');
      s2.addRow(['OrderId', 'Total']);
      s2.addRow([1001, 42.5]);
    });

    const text = await extractTextFromFile(filePath);

    expect(text).toContain('Sheet: Customers');
    expect(text).toContain('Name,Age,Active');
    expect(text).toContain('Ada Lovelace,36,true');
    expect(text).toContain('Sheet: Orders');
    expect(text).toContain('OrderId,Total');
    expect(text).toContain('1001,42.5');
  });

  it('returns empty text for an empty workbook', async () => {
    const filePath = await writeWorkbook('empty.xlsx', (wb) => {
      wb.addWorksheet('Blank');
    });

    const text = await extractTextFromFile(filePath);
    expect(text).toBe('');
  });

  it('preserves unicode content', async () => {
    const filePath = await writeWorkbook('unicode.xlsx', (wb) => {
      const sheet = wb.addWorksheet('Sheet1');
      sheet.addRow(['café', '日本語', '🎉 emoji', 'Ñoño']);
    });

    const text = await extractTextFromFile(filePath);
    expect(text).toContain('café');
    expect(text).toContain('日本語');
    expect(text).toContain('🎉 emoji');
    expect(text).toContain('Ñoño');
  });

  it('formats dates and preserves numbers and booleans', async () => {
    const filePath = await writeWorkbook('dates-numbers.xlsx', (wb) => {
      const sheet = wb.addWorksheet('Sheet1');
      sheet.addRow([new Date(Date.UTC(2024, 0, 15)), 3.14159, true, false, -7]);
    });

    const text = await extractTextFromFile(filePath);
    expect(text).toContain('2024-01-15');
    expect(text).toContain('3.14159');
    expect(text).toContain('true');
    expect(text).toContain('false');
    expect(text).toContain('-7');
  });

  it('reads the cached formula result without re-evaluating it', async () => {
    const filePath = await writeWorkbook('formulas.xlsx', (wb) => {
      const sheet = wb.addWorksheet('Sheet1');
      sheet.getCell('A1').value = 10;
      sheet.getCell('A2').value = { formula: 'A1*2', result: 20 };
      // A stale cached result: a correct implementation must trust this
      // value rather than recomputing the formula.
      sheet.getCell('A3').value = { formula: 'A1*100', result: 999 };
    });

    const text = await extractTextFromFile(filePath);
    expect(text).toContain('20');
    expect(text).toContain('999');
    expect(text).not.toContain('1000');
  });

  it('surfaces a formula error result as text instead of crashing', async () => {
    const filePath = await writeWorkbook('formula-error.xlsx', (wb) => {
      const sheet = wb.addWorksheet('Sheet1');
      sheet.getCell('A1').value = { formula: '1/0', result: { error: '#DIV/0!' } };
    });

    const text = await extractTextFromFile(filePath);
    expect(text).toContain('#DIV/0!');
  });

  it('shows a merged cell value once, at the master cell, and blank elsewhere', async () => {
    const filePath = await writeWorkbook('merged.xlsx', (wb) => {
      const sheet = wb.addWorksheet('Sheet1');
      sheet.mergeCells('A1:C1');
      sheet.getCell('A1').value = 'Quarterly Total';
      sheet.getCell('A2').value = 'Q1';
      sheet.getCell('B2').value = 'Q2';
      sheet.getCell('C2').value = 'Q3';
    });

    const text = await extractTextFromFile(filePath);
    const line = text.split('\n').find((l) => l.startsWith('Quarterly Total'));
    expect(line).toBe('Quarterly Total,,');
  });

  it('returns empty text for a corrupt/malformed xlsx file without throwing', async () => {
    const filePath = join(dir, 'corrupt.xlsx');
    await writeFile(filePath, Buffer.from('this is not a zip file at all'));

    const text = await extractTextFromFile(filePath);
    expect(text).toBe('');
  });

  it('truncates gracefully instead of hanging when a workbook exceeds the worksheet limit', async () => {
    const filePath = await writeWorkbook('too-many-sheets.xlsx', (wb) => {
      for (let i = 0; i < 55; i++) {
        const sheet = wb.addWorksheet(`Sheet${i}`);
        sheet.addRow([`content-${i}`]);
      }
    });

    const text = await extractTextFromFile(filePath);

    expect(text).toContain('Sheet: Sheet0');
    expect(text).toContain('content-0');
    expect(text).toContain('Sheet: Sheet49');
    // The 51st worksheet (index 50) is past the cap and must not appear.
    expect(text).not.toContain('Sheet: Sheet50');
    expect(text).not.toContain('content-50');
    expect(text).toContain('[extraction truncated: worksheet limit reached]');
  });

  it('actually cuts off a slow parse during the initial read, not just the post-read loop', async () => {
    // Large enough that ExcelJS's own workbook.xlsx.readFile() — the part
    // that happens BEFORE our row/cell budget loop even starts — takes a
    // few hundred ms on its own. That read is a single buffer-then-parse
    // step with no budget checks of its own; the only thing that can stop
    // it mid-flight is the worker being killed from outside.
    const filePath = await writeWorkbook('slow-read.xlsx', (wb) => {
      const sheet = wb.addWorksheet('Big');
      for (let r = 1; r <= 20000; r++) {
        sheet.addRow(Array.from({ length: 10 }, (_, c) => `value-${r}-${c}`));
      }
    });

    process.env.XLSX_HARD_TIMEOUT_MS_TEST_OVERRIDE = '50';
    try {
      const startedAt = Date.now();
      const text = await extractTextFromFile(filePath);
      const elapsedMs = Date.now() - startedAt;

      // An uninterrupted read+extract of this file takes several hundred ms
      // (measured well over 400ms outside the test). A real hard kill at
      // ~50ms must return far sooner than that — bounded well under what an
      // uninterrupted parse would take, not just "eventually".
      expect(elapsedMs).toBeLessThan(400);
      // Terminated before the worker could post any result back.
      expect(text).toBe('');
    } finally {
      delete process.env.XLSX_HARD_TIMEOUT_MS_TEST_OVERRIDE;
    }
  });

  it('still extracts a legitimate file correctly with the hard timeout in place', async () => {
    const filePath = await writeWorkbook('legit.xlsx', (wb) => {
      const sheet = wb.addWorksheet('Sheet1');
      sheet.addRow(['Name', 'Amount']);
      sheet.addRow(['Ada', 42]);
    });

    const text = await extractTextFromFile(filePath);

    expect(text).toContain('Sheet: Sheet1');
    expect(text).toContain('Name,Amount');
    expect(text).toContain('Ada,42');
  });

  it('rejects a real file outside the uploads root instead of reading it', async () => {
    const secretPath = join(tmpdir(), `xlsx-secret-${Date.now()}.xlsx`);
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet('Secret').addRow(['top-secret-value']);
    await wb.xlsx.writeFile(secretPath);

    try {
      // secretPath genuinely exists and is a valid xlsx file; it's just
      // outside the uploads root, which is what must be rejected.
      const text = await extractTextFromFile(secretPath);
      expect(text).toBe('');
    } finally {
      await rm(secretPath, { force: true });
    }
  });

  it('rejects a traversal sequence that escapes the uploads root to reach a real file', async () => {
    const secretPath = join(tmpdir(), `xlsx-secret-traverse-${Date.now()}.xlsx`);
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet('Secret').addRow(['top-secret-value']);
    await wb.xlsx.writeFile(secretPath);

    try {
      // Built with '..' segments, like resolveFilePath's own doc comment
      // warns about, rather than passed as an already-resolved path.
      const relEscape = relative(dir, secretPath);
      const traversalPath = `${dir}/${relEscape}`;
      expect(traversalPath).toContain('..');

      const text = await extractTextFromFile(traversalPath);
      expect(text).toBe('');
    } finally {
      await rm(secretPath, { force: true });
    }
  });
});
