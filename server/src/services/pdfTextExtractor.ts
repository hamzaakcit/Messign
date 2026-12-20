import { existsSync } from 'fs';
import { readFile, realpath, stat } from 'fs/promises';
import { inflateRawSync } from 'zlib';
import path from 'path';
import ssf from 'ssf';
import type { Cell } from 'exceljs';

const formatSpreadsheetValue = ssf.format;

function uploadRoot(): string {
  return path.resolve(process.env.UPLOAD_DIR || path.resolve(process.cwd(), 'uploads'));
}

function isInsideRoot(resolvedPath: string, root: string): boolean {
  return resolvedPath === root || resolvedPath.startsWith(`${root}${path.sep}`);
}

function resolveFilePath(uploadUrl: string): string {
  const cleaned = uploadUrl.replace(/^\/uploads\//, '');
  const root = uploadRoot();
  const resolved = path.resolve(root, cleaned);
  if (!isInsideRoot(resolved, root)) {
    throw new Error('Path traversal detected');
  }
  return resolved;
}

const SUPPORTED_EXTENSIONS = new Set([
  '.pdf', '.pptx', '.docx', '.xlsx',
  '.txt', '.csv', '.md', '.json', '.xml', '.html', '.htm', '.log', '.rtf',
]);

export function isExtractable(fileName: string): boolean {
  return SUPPORTED_EXTENSIONS.has(path.extname(fileName).toLowerCase());
}

/** Strip C0/C1 controls and Unicode line separators before writing a log line. */
export function sanitizeLogText(value: unknown): string {
  const text = value instanceof Error ? value.message : String(value ?? '');
  // Keep the newline replacement local to each log site as well; CodeQL recognizes that form.
  return text.replace(/\n|\r/g, '').replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g, '');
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

/** Knowledge-base multipart uploads are capped at 50 MiB of compressed bytes. */
export const KNOWLEDGE_UPLOAD_MAX_BYTES = 50 * 1024 * 1024;

/**
 * Parsing bounds for uploaded workbooks.
 *
 * The 50 MiB upload cap applies to the compressed `.xlsx` only. These limits
 * bound zip inflation and the in-memory parse that follows:
 * - compressed file size: 50 MiB
 * - zip entries: 512
 * - uncompressed bytes per entry: 100 MiB
 * - total uncompressed zip bytes: 200 MiB
 * - rows per sheet: 20,000
 * - columns per sheet: 256
 * - processed cells: 500,000
 * - extracted UTF-8 output: 50 MiB, checked as each row is accumulated
 *
 * ExcelJS still loads the workbook after the zip budget passes. The upload
 * size limit alone does not bound decompressed memory.
 */
export const XLSX_MAX_ROWS_PER_SHEET = 20_000;
export const XLSX_MAX_COLUMNS_PER_SHEET = 256;
export const XLSX_MAX_CELLS = 500_000;
export const XLSX_MAX_OUTPUT_BYTES = KNOWLEDGE_UPLOAD_MAX_BYTES;
export const XLSX_MAX_ZIP_ENTRIES = 512;
export const XLSX_MAX_ENTRY_UNCOMPRESSED_BYTES = 100 * 1024 * 1024;
export const XLSX_MAX_UNCOMPRESSED_BYTES = 200 * 1024 * 1024;

export class XlsxExtractionLimitError extends Error {
  readonly code = 'XLSX_EXTRACTION_LIMIT';

  constructor(readonly limit: string) {
    super(`XLSX extraction limit exceeded: ${limit}`);
    this.name = 'XlsxExtractionLimitError';
  }
}

export function isXlsxExtractionLimitError(error: unknown): error is XlsxExtractionLimitError {
  return error instanceof XlsxExtractionLimitError;
}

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

function utf8Bytes(value: string): number {
  return Buffer.byteLength(value, 'utf8');
}

async function realRootOrEmpty(root: string): Promise<string> {
  try {
    return await realpath(root);
  } catch {
    return '';
  }
}

async function assertZipWithinBudget(filePath: string): Promise<void> {
  const AdmZip = (await import('adm-zip')).default;
  const zip = new AdmZip(filePath);
  const entries = zip.getEntries();
  if (entries.length > XLSX_MAX_ZIP_ENTRIES) {
    throw new XlsxExtractionLimitError('zip-entries');
  }

  let totalUncompressed = 0;
  for (const entry of entries) {
    if (entry.isDirectory) continue;
    if (entry.header.encrypted) {
      throw new Error('Encrypted workbook entries are not supported');
    }

    const remaining = XLSX_MAX_UNCOMPRESSED_BYTES - totalUncompressed;
    const entryBudget = Math.min(XLSX_MAX_ENTRY_UNCOMPRESSED_BYTES, remaining);
    if (entryBudget <= 0) {
      throw new XlsxExtractionLimitError('uncompressed-bytes');
    }

    const method = entry.header.method;
    const compressed = entry.getCompressedData();
    let uncompressedLength = 0;
    try {
      if (method === 0) {
        uncompressedLength = compressed.length;
      } else if (method === 8) {
        uncompressedLength = inflateRawSync(compressed, { maxOutputLength: entryBudget }).length;
      } else {
        throw new Error(`Unsupported zip compression method ${method}`);
      }
    } catch (error) {
      if (error instanceof RangeError && 'code' in error && error.code === 'ERR_BUFFER_TOO_LARGE') {
        throw new XlsxExtractionLimitError(
          remaining < XLSX_MAX_ENTRY_UNCOMPRESSED_BYTES ? 'uncompressed-bytes' : 'entry-uncompressed-bytes',
        );
      }
      throw error;
    }

    if (uncompressedLength > XLSX_MAX_ENTRY_UNCOMPRESSED_BYTES) {
      throw new XlsxExtractionLimitError('entry-uncompressed-bytes');
    }
    totalUncompressed += uncompressedLength;
    if (totalUncompressed > XLSX_MAX_UNCOMPRESSED_BYTES) {
      throw new XlsxExtractionLimitError('uncompressed-bytes');
    }
  }
}

async function extractXlsx(filePath: string): Promise<string> {
  if (filePath.includes('\0')) {
    throw new Error('Invalid extract path');
  }

  // Keep path.resolve + startsWith in this function so CodeQL treats later sinks as sanitized.
  const resolved = path.resolve(filePath);
  const upload = uploadRoot();
  const cwdUploads = path.resolve(process.cwd(), 'uploads');
  let realFile: string | undefined;
  if (resolved.startsWith(`${upload}${path.sep}`)) {
    realFile = await realpath(resolved);
  } else if (resolved.startsWith(`${cwdUploads}${path.sep}`)) {
    realFile = await realpath(resolved);
  } else {
    throw new Error('Path traversal detected');
  }

  const realUpload = await realRootOrEmpty(upload);
  const realCwdUploads = await realRootOrEmpty(cwdUploads);
  if (realUpload && realFile.startsWith(`${realUpload}${path.sep}`)) {
    // real path stays under the uploads root
  } else if (realCwdUploads && realFile.startsWith(`${realCwdUploads}${path.sep}`)) {
    // real path stays under the cwd uploads root
  } else {
    throw new Error('Path traversal detected');
  }

  const fileStat = await stat(realFile);
  if (fileStat.size > KNOWLEDGE_UPLOAD_MAX_BYTES) {
    throw new XlsxExtractionLimitError('compressed-bytes');
  }
  await assertZipWithinBudget(realFile);

  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(realFile);

  let text = '';
  let outputBytes = 0;
  let processedCells = 0;

  const appendOutput = (chunk: string): void => {
    const nextBytes = outputBytes + utf8Bytes(chunk);
    if (nextBytes > XLSX_MAX_OUTPUT_BYTES) {
      throw new XlsxExtractionLimitError('output-bytes');
    }
    text += chunk;
    outputBytes = nextBytes;
  };

  for (const sheet of workbook.worksheets) {
    if (sheet.rowCount > XLSX_MAX_ROWS_PER_SHEET || sheet.columnCount > XLSX_MAX_COLUMNS_PER_SHEET) {
      throw new XlsxExtractionLimitError(
        sheet.rowCount > XLSX_MAX_ROWS_PER_SHEET ? 'rows' : 'columns',
      );
    }

    const lines: string[] = [];
    let pendingBytes = utf8Bytes(text) + utf8Bytes(`Sheet: ${sheet.name}\n`) + utf8Bytes('\n\n');
    for (let rowNumber = 1; rowNumber <= sheet.rowCount; rowNumber += 1) {
      const row = sheet.getRow(rowNumber);
      const cells: string[] = [];
      for (let columnNumber = 1; columnNumber <= sheet.columnCount; columnNumber += 1) {
        processedCells += 1;
        if (processedCells > XLSX_MAX_CELLS) {
          throw new XlsxExtractionLimitError('cells');
        }
        cells.push(csvEscape(cellDisplayText(row.getCell(columnNumber))));
      }
      const line = cells.join(',');
      pendingBytes += utf8Bytes(line) + (lines.length > 0 ? 1 : 0);
      if (pendingBytes > XLSX_MAX_OUTPUT_BYTES) {
        throw new XlsxExtractionLimitError('output-bytes');
      }
      lines.push(line);
    }

    const csv = lines.join('\n');
    if (csv.trim()) {
      appendOutput(`Sheet: ${sheet.name}\n${csv.trim()}\n\n`);
    }
  }

  const trimmed = text.trim();
  if (utf8Bytes(trimmed) > XLSX_MAX_OUTPUT_BYTES) {
    throw new XlsxExtractionLimitError('output-bytes');
  }
  return trimmed;
}

function extractPlainText(buffer: Buffer): string {
  return buffer.toString('utf-8').trim();
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export async function extractTextFromFile(filePath: string): Promise<string> {
  if (!existsSync(filePath)) {
    console.warn(
      '[extract] File not found:',
      String(filePath).replace(/\n|\r/g, '').replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g, ''),
    );
    return '';
  }

  const ext = path.extname(filePath).toLowerCase();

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
        console.warn(
          '[extract] Unsupported format:',
          String(ext).replace(/\n|\r/g, '').replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g, ''),
        );
        return '';
    }
  } catch (e) {
    if (isXlsxExtractionLimitError(e)) {
      console.warn(
        '[extract] XLSX limit exceeded:',
        String(e.limit).replace(/\n|\r/g, '').replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g, ''),
      );
      throw e;
    }
    const failurePath = String(filePath).replace(/\n|\r/g, '').replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g, '');
    const failureMessage = (e instanceof Error ? e.message : String(e))
      .replace(/\n|\r/g, '')
      .replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g, '');
    console.error('[extract] Failed for', failurePath, failureMessage);
    return '';
  }
}

export async function extractTextFromUploadUrl(uploadUrl: string): Promise<string> {
  const ext = path.extname(uploadUrl).toLowerCase();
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
