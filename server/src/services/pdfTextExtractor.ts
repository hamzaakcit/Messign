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

function csvEscape(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

function formulaResultText(result: unknown): string {
  if (result == null) return '';
  if (typeof result === 'boolean') return result ? 'TRUE' : 'FALSE';
  if (typeof result === 'number' || typeof result === 'string') return String(result);
  if (result instanceof Date) return result.toISOString();
  if (typeof result === 'object' && 'error' in result && typeof result.error === 'string') {
    return result.error;
  }
  return '';
}

function cellDisplayText(value: unknown): string {
  if (value == null || value === '') return '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'number' || typeof value === 'string') return String(value);
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== 'object') return '';

  if ('richText' in value && Array.isArray(value.richText)) {
    return value.richText
      .map((part) => (part && typeof part === 'object' && 'text' in part ? String(part.text ?? '') : ''))
      .join('');
  }
  if ('formula' in value || 'sharedFormula' in value) {
    return formulaResultText('result' in value ? value.result : undefined);
  }
  if ('text' in value && value.text != null) return String(value.text);
  if ('error' in value && value.error != null) return String(value.error);
  if ('result' in value) return formulaResultText(value.result);
  return '';
}

async function extractXlsx(filePath: string): Promise<string> {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);

  let text = '';
  for (const sheet of workbook.worksheets) {
    const lines: string[] = [];
    for (let rowNumber = 1; rowNumber <= sheet.rowCount; rowNumber += 1) {
      const row = sheet.getRow(rowNumber);
      const cells: string[] = [];
      for (let columnNumber = 1; columnNumber <= sheet.columnCount; columnNumber += 1) {
        cells.push(csvEscape(cellDisplayText(row.getCell(columnNumber).value)));
      }
      lines.push(cells.join(','));
    }
    const csv = lines.join('\n');
    if (csv.trim()) text += `Sheet: ${sheet.name}\n${csv.trim()}\n\n`;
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
