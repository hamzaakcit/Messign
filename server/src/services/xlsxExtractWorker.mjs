/**
 * Runs the actual xlsx parse off the main thread so the parent can enforce a
 * genuine hard timeout: worker_threads.Worker#terminate() stops this thread
 * immediately, even mid a synchronous/CPU-bound parse, unlike a Promise race
 * (which only stops the caller from waiting; the parse itself keeps running).
 * Plain JS, not TypeScript: a worker entry must load identically under tsx
 * (dev), vitest (test) and plain `node dist/...` (prod) with no build step
 * or loader-propagation concerns of its own.
 */
import { parentPort, workerData } from 'node:worker_threads';

const XLSX_MAX_WORKSHEETS = 50;
const XLSX_MAX_ROWS_PER_SHEET = 20_000;
const XLSX_MAX_CELLS_TOTAL = 200_000;
const XLSX_TIME_BUDGET_MS = 10_000;

function csvEscape(value) {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatXlsxDate(date) {
  const iso = date.toISOString();
  const isMidnightUtc = iso.endsWith('T00:00:00.000Z');
  return isMidnightUtc ? iso.slice(0, 10) : iso;
}

// Reads the cached value only; never evaluates a formula or follows a
// reference, so a crafted workbook can't trigger formula execution or
// external-reference lookups during extraction.
function xlsxCellText(cell, ValueType) {
  if (cell.isMerged && cell.master !== cell) return '';

  switch (cell.type) {
    case ValueType.Null:
      return '';
    case ValueType.Date:
      return cell.value instanceof Date ? formatXlsxDate(cell.value) : String(cell.value ?? '');
    case ValueType.Error: {
      const value = cell.value;
      return value?.error ? String(value.error) : '';
    }
    case ValueType.Formula: {
      const result = cell.result;
      if (result == null) return '';
      if (result instanceof Date) return formatXlsxDate(result);
      if (typeof result === 'object' && 'error' in result) return String(result.error);
      return String(result);
    }
    default:
      return cell.text ?? '';
  }
}

async function extractXlsxText(filePath) {
  const mod = await import('exceljs');
  const ExcelJS = mod.default ?? mod;

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);

  const startedAt = Date.now();
  let cellsProcessed = 0;
  let truncated = null;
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

    const lines = [];
    const rowCount = Math.min(sheet.rowCount, XLSX_MAX_ROWS_PER_SHEET);
    if (sheet.rowCount > XLSX_MAX_ROWS_PER_SHEET) truncated = 'row limit reached';

    for (let rowNumber = 1; rowNumber <= rowCount; rowNumber++) {
      if (rowNumber % 500 === 0 && Date.now() - startedAt > XLSX_TIME_BUDGET_MS) {
        truncated = 'time budget exceeded';
        break outer;
      }

      const row = sheet.getRow(rowNumber);
      const fields = [];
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

try {
  const text = await extractXlsxText(workerData.filePath);
  parentPort.postMessage({ text });
} catch (error) {
  parentPort.postMessage({ error: error instanceof Error ? error.message : String(error) });
}
