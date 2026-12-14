import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import { resolve, extname } from 'path';

const UPLOAD_BASE = resolve(process.env.UPLOAD_DIR || resolve(process.cwd(), 'uploads'));

function resolveFilePath(uploadUrl: string): string {
  const cleaned = uploadUrl.replace(/^\/uploads\//, '');
  const resolved = resolve(UPLOAD_BASE, cleaned);
  if (!resolved.startsWith(UPLOAD_BASE)) {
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

const XLSX_MAX_WORKSHEETS = 50;
const XLSX_MAX_ROWS_PER_SHEET = 20_000;
const XLSX_MAX_CELLS_TOTAL = 200_000;
const XLSX_TIME_BUDGET_MS = 10_000;
const XLSX_PARSE_TIMEOUT_MS = 15_000;

function csvEscape(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatXlsxDate(date: Date): string {
  const iso = date.toISOString();
  const isMidnightUtc = iso.endsWith('T00:00:00.000Z');
  return isMidnightUtc ? iso.slice(0, 10) : iso;
}

// Reads the cached value only; never evaluates a formula or follows a
// reference, so a crafted workbook can't trigger formula execution or
// external-reference lookups during extraction.
function xlsxCellText(cell: import('exceljs').Cell, ValueType: typeof import('exceljs').ValueType): string {
  if (cell.isMerged && cell.master !== cell) return '';

  switch (cell.type) {
    case ValueType.Null:
      return '';
    case ValueType.Date:
      return cell.value instanceof Date ? formatXlsxDate(cell.value) : String(cell.value ?? '');
    case ValueType.Error: {
      const value = cell.value as { error?: string } | null;
      return value?.error ? String(value.error) : '';
    }
    case ValueType.Formula: {
      const result = cell.result;
      if (result == null) return '';
      if (result instanceof Date) return formatXlsxDate(result);
      if (typeof result === 'object' && 'error' in result) return String((result as { error: string }).error);
      return String(result);
    }
    default:
      return cell.text ?? '';
  }
}

async function extractXlsx(filePath: string): Promise<string> {
  const mod = await import('exceljs');
  const ExcelJS = (mod as unknown as { default?: typeof mod }).default ?? mod;

  const workbook = new ExcelJS.Workbook();
  await Promise.race([
    workbook.xlsx.readFile(filePath),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('xlsx parse timed out')), XLSX_PARSE_TIMEOUT_MS),
    ),
  ]);

  const startedAt = Date.now();
  let cellsProcessed = 0;
  let truncated: string | null = null;
  let text = '';

  const sheets = workbook.worksheets.slice(0, XLSX_MAX_WORKSHEETS);
  if (workbook.worksheets.length > XLSX_MAX_WORKSHEETS) {
    truncated = 'worksheet limit reached';
  }

  outer: for (const sheet of sheets) {
    if (Date.now() - startedAt > XLSX_TIME_BUDGET_MS) {
      truncated = 'time budget exceeded';
      break;
    }

    const lines: string[] = [];
    const rowCount = Math.min(sheet.rowCount, XLSX_MAX_ROWS_PER_SHEET);
    if (sheet.rowCount > XLSX_MAX_ROWS_PER_SHEET) truncated = 'row limit reached';

    for (let rowNumber = 1; rowNumber <= rowCount; rowNumber++) {
      if (rowNumber % 500 === 0 && Date.now() - startedAt > XLSX_TIME_BUDGET_MS) {
        truncated = 'time budget exceeded';
        break outer;
      }

      const row = sheet.getRow(rowNumber);
      const fields: string[] = [];
      for (let col = 1; col <= sheet.columnCount; col++) {
        if (cellsProcessed >= XLSX_MAX_CELLS_TOTAL) {
          truncated = 'cell limit reached';
          break outer;
        }
        cellsProcessed++;
        fields.push(csvEscape(xlsxCellText(row.getCell(col), ExcelJS.ValueType)));
      }
      const line = fields.join(',');
      if (line.replace(/,/g, '').trim()) lines.push(line);
    }

    const csv = lines.join('\n').trim();
    if (csv) text += `Sheet: ${sheet.name}\n${csv}\n\n`;
  }

  if (truncated) text += `[extraction truncated: ${truncated}]\n`;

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
