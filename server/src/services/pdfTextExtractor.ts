import { existsSync } from 'fs';
import { readFile, stat } from 'fs/promises';
import { resolve, extname, sep } from 'path';
import ssf from 'ssf';
import type { Cell } from 'exceljs';

const formatSpreadsheetValue = ssf.format;

const UPLOAD_BASE = resolve(process.env.UPLOAD_DIR || resolve(process.cwd(), 'uploads'));

function resolveFilePath(uploadUrl: string): string {
  const cleaned = uploadUrl.replace(/^\/uploads\//, '');
  const resolved = resolve(UPLOAD_BASE, cleaned);
  if (!resolved.startsWith(UPLOAD_BASE)) {
    throw new Error('Path traversal detected');
  }
  return resolved;
}

function isInsideRoot(resolvedPath: string, root: string): boolean {
  const normalizedRoot = root.endsWith(sep) ? root : `${root}${sep}`;
  return resolvedPath === root || resolvedPath.startsWith(normalizedRoot);
}

/** Resolve an extractor path and keep filesystem access inside uploads or the process cwd. */
function resolveExtractPath(filePath: string): string {
  if (filePath.includes('\0')) {
    throw new Error('Invalid extract path');
  }
  const resolved = resolve(filePath);
  const allowedRoots = [UPLOAD_BASE, resolve(process.cwd())];
  if (!allowedRoots.some((root) => isInsideRoot(resolved, root))) {
    throw new Error('Path traversal detected');
  }
  return resolved;
}

const SUPPORTED_EXTENSIONS = new Set([
  '.pdf', '.pptx', '.docx', '.xlsx',
  '.txt', '.csv', '.md', '.json', '.xml', '.html', '.htm', '.log', '.rtf',
]);

export function isExtractable(fileName: string): boolean {
  return SUPPORTED_EXTENSIONS.has(extname(fileName).toLowerCase());
}

async function extractPdf(buffer: Buffer): Promise<string> {
  const pdfParse = (await import('pdf-parse')).default;
  const data = await pdfParse(buffer);
  return data.text?.trim() ?? '';
}

async function extractPptx(filePath: string): Promise<string> {
  const AdmZip = (await import('adm-zip')).default;
  const zip = new AdmZip(filePath);
  const entries = zip.getEntries();
  let text = '';
  const slideEntries = entries
    .filter((e: { entryName: string }) => /ppt\/slides\/slide\d+\.xml/.test(e.entryName))
    .sort((a: { entryName: string }, b: { entryName: string }) => {
      const numA = parseInt(a.entryName.match(/slide(\d+)/)?.[1] ?? '0');
      const numB = parseInt(b.entryName.match(/slide(\d+)/)?.[1] ?? '0');
      return numA - numB;
    });

  for (const entry of slideEntries) {
    const xml = entry.getData().toString('utf-8');
    const matches = xml.match(/<a:t>([^<]*)<\/a:t>/g) || [];
    const slideText = matches.map((m: string) => m.replace(/<\/?a:t>/g, '')).join(' ');
    if (slideText.trim()) text += slideText.trim() + '\n\n';
  }
  return text.trim();
}

async function extractDocx(filePath: string): Promise<string> {
  const mammoth = await import('mammoth');
  const result = await mammoth.extractRawText({ path: filePath });
  return result.value?.trim() ?? '';
}

/** Knowledge-base multipart uploads are capped at 50 MiB. */
export const KNOWLEDGE_UPLOAD_MAX_BYTES = 50 * 1024 * 1024;

/**
 * Extraction bounds for uploaded workbooks. A 50 MiB .xlsx can declare Excel's
 * full 1,048,576 × 16,384 grid from a single distant cell, so parsing is capped
 * well below that grid and at the same byte budget as the upload policy.
 */
export const XLSX_MAX_ROWS_PER_SHEET = 20_000;
export const XLSX_MAX_COLUMNS_PER_SHEET = 256;
export const XLSX_MAX_CELLS = 500_000;
export const XLSX_MAX_OUTPUT_CHARS = KNOWLEDGE_UPLOAD_MAX_BYTES;

function csvEscape(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

function excelSerialFromDate(date: Date): number {
  return date.getTime() / 86_400_000 + 25569;
}

function formatNumericDisplay(value: number | Date, numFmt: string | undefined): string {
  const serial = value instanceof Date ? excelSerialFromDate(value) : value;
  if (!numFmt || numFmt === 'General') {
    return value instanceof Date ? formatSpreadsheetValue(14, serial) : String(value);
  }
  // ExcelJS reports built-in format 14 as mm-dd-yy; sheet_to_csv rendered that id as m/d/yy.
  const format = numFmt === 'mm-dd-yy' ? 14 : numFmt;
  try {
    return formatSpreadsheetValue(format, serial);
  } catch {
    return value instanceof Date ? formatSpreadsheetValue(14, serial) : String(value);
  }
}

function formulaResultText(result: unknown, numFmt: string | undefined): string {
  if (result == null) return '';
  if (typeof result === 'boolean') return result ? 'TRUE' : 'FALSE';
  if (typeof result === 'number') return formatNumericDisplay(result, numFmt);
  if (typeof result === 'string') return result;
  if (result instanceof Date) return formatNumericDisplay(result, numFmt);
  if (typeof result === 'object' && 'error' in result && typeof result.error === 'string') {
    return result.error;
  }
  return '';
}

function cellDisplayText(cell: Cell): string {
  const value = cell.value;
  const numFmt = cell.numFmt;
  if (value == null || value === '') return '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'number') return formatNumericDisplay(value, numFmt);
  if (typeof value === 'string') return value;
  if (value instanceof Date) return formatNumericDisplay(value, numFmt);
  if (typeof value !== 'object') return '';

  if ('richText' in value && Array.isArray(value.richText)) {
    return value.richText
      .map((part) => (part && typeof part === 'object' && 'text' in part ? String(part.text ?? '') : ''))
      .join('');
  }
  if ('formula' in value || 'sharedFormula' in value) {
    return formulaResultText('result' in value ? value.result : undefined, numFmt);
  }
  if ('text' in value && value.text != null) return String(value.text);
  if ('error' in value && value.error != null) return String(value.error);
  if ('result' in value) return formulaResultText(value.result, numFmt);
  return '';
}

async function extractXlsx(filePath: string): Promise<string> {
  const safePath = resolveExtractPath(filePath);
  const fileStat = await stat(safePath);
  if (fileStat.size > KNOWLEDGE_UPLOAD_MAX_BYTES) {
    throw new Error(`Workbook exceeds knowledge-base upload limit of ${KNOWLEDGE_UPLOAD_MAX_BYTES} bytes`);
  }

  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(safePath);

  let text = '';
  let processedCells = 0;
  for (const sheet of workbook.worksheets) {
    const rowLimit = Math.min(sheet.rowCount, XLSX_MAX_ROWS_PER_SHEET);
    const columnLimit = Math.min(sheet.columnCount, XLSX_MAX_COLUMNS_PER_SHEET);
    const lines: string[] = [];
    for (let rowNumber = 1; rowNumber <= rowLimit; rowNumber += 1) {
      const row = sheet.getRow(rowNumber);
      const cells: string[] = [];
      for (let columnNumber = 1; columnNumber <= columnLimit; columnNumber += 1) {
        processedCells += 1;
        if (processedCells > XLSX_MAX_CELLS) {
          console.warn('[extract] Workbook cell limit reached');
          const csv = lines.join('\n');
          if (csv.trim()) text += `Sheet: ${sheet.name}\n${csv.trim()}\n\n`;
          return text.trim().slice(0, XLSX_MAX_OUTPUT_CHARS);
        }
        cells.push(csvEscape(cellDisplayText(row.getCell(columnNumber))));
      }
      lines.push(cells.join(','));
    }
    if (sheet.rowCount > XLSX_MAX_ROWS_PER_SHEET || sheet.columnCount > XLSX_MAX_COLUMNS_PER_SHEET) {
      console.warn('[extract] Workbook sheet dimensions truncated');
    }
    const csv = lines.join('\n');
    if (csv.trim()) text += `Sheet: ${sheet.name}\n${csv.trim()}\n\n`;
    if (text.length >= XLSX_MAX_OUTPUT_CHARS) {
      console.warn('[extract] Workbook output limit reached');
      return text.trim().slice(0, XLSX_MAX_OUTPUT_CHARS);
    }
  }
  return text.trim();
}

function extractPlainText(buffer: Buffer): string {
  return buffer.toString('utf-8').trim();
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export async function extractTextFromFile(filePath: string): Promise<string> {
  if (!existsSync(filePath)) {
    console.warn('[extract] File not found:', filePath);
    return '';
  }

  const ext = extname(filePath).toLowerCase();

  try {
    switch (ext) {
      case '.pdf':
        return await extractPdf(await readFile(filePath));
      case '.pptx':
        return await extractPptx(filePath);
      case '.docx':
        return await extractDocx(filePath);
      case '.xlsx':
        return await extractXlsx(filePath);
      case '.html':
      case '.htm':
        return stripHtml(await readFile(filePath, 'utf-8'));
      case '.txt': case '.csv': case '.md': case '.json':
      case '.xml': case '.log': case '.rtf':
        return extractPlainText(await readFile(filePath));
      default:
        console.warn('[extract] Unsupported format:', ext);
        return '';
    }
  } catch (e) {
    console.error('[extract] Failed for', filePath, e);
    return '';
  }
}

export async function extractTextFromUploadUrl(uploadUrl: string): Promise<string> {
  const ext = extname(uploadUrl).toLowerCase();
  if (!SUPPORTED_EXTENSIONS.has(ext)) return '';
  const filePath = resolveFilePath(uploadUrl);
  return extractTextFromFile(filePath);
}

interface Attachment { url: string; fileName: string; }

export async function extractTextFromAttachments(attachments: Attachment[]): Promise<string> {
  if (!attachments?.length) return '';

  const texts = await Promise.all(
    attachments
      .filter(a => isExtractable(a.fileName || a.url))
      .map(a => extractTextFromUploadUrl(a.url))
  );

  return texts.filter(Boolean).join('\n\n---\n\n');
}
