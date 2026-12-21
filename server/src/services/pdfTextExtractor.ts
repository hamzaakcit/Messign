import { existsSync } from 'fs';
import { readFile, stat } from 'fs/promises';
import { resolve, extname, isAbsolute, basename } from 'path';
import { Worker } from 'worker_threads';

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

// Defense-in-depth: independent of the callers' own multer limits, which vary
// 10-50MB across the 4 upload routes that reach this extractor.
const XLSX_MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;
// Worksheet/row/cell/time budgets are enforced inside the worker (see
// xlsxExtractWorker.mjs) as the parse runs. This is the outer, OS-level
// backstop: worker_threads.Worker#terminate() kills the thread outright,
// which actually stops a parse that's stuck on a single pathological
// operation before the worker's own cooperative budget checks ever run —
// unlike the Promise.race this replaced, which only stopped the caller from
// waiting while the parse itself kept consuming CPU and memory regardless.
const XLSX_HARD_TIMEOUT_MS = 15_000;

// Re-validated here, at the point of use, rather than trusted from the
// caller: every current caller already builds filePath from a trusted
// directory plus a filename with no path separators, but this makes that
// invariant explicit and checked right before the filesystem sink instead
// of several calls away in resolveFilePath().
function assertNoPathTraversal(filePath: string): void {
  const hasTraversalSegment = filePath.split(/[\\/]+/).includes('..');
  if (!isAbsolute(filePath) || hasTraversalSegment) {
    throw new Error('Invalid file path');
  }
}

// Logging the full path risks both log injection (control characters from
// an attacker-influenced original filename) and leaking server-internal
// directory structure; the basename is enough to correlate a log line with
// the corresponding request on disk.
function logSafeName(filePath: string): string {
  return basename(filePath).replace(/[\r\n\t]/g, '_');
}

async function extractXlsx(filePath: string): Promise<string> {
  assertNoPathTraversal(filePath);

  const stats = await stat(filePath);
  if (stats.size > XLSX_MAX_FILE_SIZE_BYTES) {
    return '[extraction skipped: file exceeds xlsx size limit]';
  }

  // Test-only seam: lets a test prove the hard-kill actually fires during a
  // slow read without waiting out the real 15s timeout. Unset in prod.
  const hardTimeoutMs = Number(process.env.XLSX_HARD_TIMEOUT_MS_TEST_OVERRIDE) || XLSX_HARD_TIMEOUT_MS;

  // Always .mjs, not .ts/.js: a plain JS worker entry loads identically
  // under tsx (dev), vitest (test) and plain `node dist/...` (prod) without
  // needing a loader or caring which of those compiled this module. The
  // build script copies this file into dist/services/ next to the others.
  const workerUrl = new URL('./xlsxExtractWorker.mjs', import.meta.url);
  const worker = new Worker(workerUrl, { workerData: { filePath } });

  return new Promise<string>((resolvePromise) => {
    let settled = false;

    const hardTimeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      console.error('[extract] xlsx hard timeout exceeded, terminating worker for', logSafeName(filePath));
      worker.terminate().catch(() => { /* already dead */ });
      resolvePromise('');
    }, hardTimeoutMs);

    worker.once('message', (msg: { text?: string; error?: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimeout);
      if (msg.error) {
        console.error(
          '[extract] xlsx worker reported error for',
          logSafeName(filePath),
          String(msg.error).replace(/[\r\n]/g, ' '),
        );
        resolvePromise('');
      } else {
        resolvePromise(msg.text ?? '');
      }
      worker.terminate().catch(() => { /* already exiting */ });
    });

    worker.once('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimeout);
      const message = err instanceof Error ? err.message : String(err);
      console.error('[extract] xlsx worker crashed for', logSafeName(filePath), message.replace(/[\r\n]/g, ' '));
      resolvePromise('');
    });
  });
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
