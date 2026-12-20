import type { NextFunction, Request, Response } from 'express';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../db/index.js', () => ({
  query: vi.fn(),
}));

vi.mock('../../../db/knowledgeV2Db.js', () => ({
  createDocument: vi.fn(),
  updateDocument: vi.fn(),
  logAudit: vi.fn(),
}));

vi.mock('../../../db/knowledgeHubHybrid.js', () => ({
  listDocuments: vi.fn(),
  getDocumentById: vi.fn(),
}));

vi.mock('../../../middleware/knowledgePermissions.js', () => ({
  canAccessDocument: vi.fn(),
  requireKnowledgeRole: () => (_req: Request, _res: Response, next: NextFunction) => next(),
}));

vi.mock('../../../services/knowledgePDF.js', () => ({
  generateDocumentPDF: vi.fn(),
}));

vi.mock('../../../services/knowledgeEmbeddings.js', () => ({
  embedDocument: vi.fn(),
}));

vi.mock('../../../services/rag/ingest.js', () => ({
  ingestDocument: vi.fn(),
  batchIngest: vi.fn(),
  removeDocumentFromRAG: vi.fn(),
}));

vi.mock('../../../services/ai/sync/ragOutbox.js', () => ({
  enqueueRagOutboxEvent: vi.fn(),
}));

vi.mock('../../../services/rag/db.js', () => ({
  setupRAGSchema: vi.fn(),
}));

vi.mock('../../../events/index.js', () => ({
  eventBus: { emit: vi.fn() },
}));

import { query } from '../../../db/index.js';
import * as db from '../../../db/knowledgeV2Db.js';
import { canAccessDocument } from '../../../middleware/knowledgePermissions.js';
import { enqueueRagOutboxEvent } from '../../../services/ai/sync/ragOutbox.js';
import { ingestDocument } from '../../../services/rag/ingest.js';
import { documentsRouter } from '../../../routes/knowledge-hub/documents.js';

const fixtures = join(dirname(fileURLToPath(import.meta.url)), '../../services/fixtures/xlsx');

function findRoute(method: 'post' | 'put', path: string) {
  const layer = documentsRouter.stack.find((entry) => {
    const route = entry.route as { path?: string; methods?: Record<string, boolean> } | undefined;
    return route?.path === path && Boolean(route.methods?.[method]);
  });
  const route = layer?.route as { stack: Array<{ handle: (req: Request, res: Response, next: NextFunction) => unknown }> } | undefined;
  if (!route) throw new Error(`Route ${method.toUpperCase()} ${path} not found`);
  return route.stack.map((item) => item.handle);
}

async function invoke(
  handlers: Array<(req: Request, res: Response, next: NextFunction) => unknown>,
  req: Partial<Request> & { userId: string },
) {
  let statusCode = 200;
  let body: unknown;
  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: unknown) {
      body = payload;
      return this;
    },
  } as unknown as Response;

  for (const handler of handlers) {
    await handler(req as Request, res, ((err?: unknown) => {
      if (err) throw err;
    }) as NextFunction);
    if (body !== undefined) break;
  }
  return { statusCode, body };
}

describe('knowledge-hub documents XLSX limit failures', () => {
  let uploadDir = '';
  let previousUploadDir: string | undefined;

  beforeEach(() => {
    previousUploadDir = process.env.UPLOAD_DIR;
    uploadDir = mkdtempSync(join(tmpdir(), 'kh-xlsx-'));
    process.env.UPLOAD_DIR = uploadDir;
    mkdirSync(join(uploadDir, 'knowledge', 'files'), { recursive: true });
    copyFileSync(join(fixtures, 'far-cell.xlsx'), join(uploadDir, 'knowledge', 'files', 'far-cell.xlsx'));
    vi.mocked(db.createDocument).mockReset();
    vi.mocked(db.updateDocument).mockReset();
    vi.mocked(db.logAudit).mockReset();
    vi.mocked(ingestDocument).mockReset();
    vi.mocked(enqueueRagOutboxEvent).mockReset();
    vi.mocked(canAccessDocument).mockReset();
    vi.mocked(query).mockReset();
  });

  afterEach(() => {
    if (previousUploadDir === undefined) delete process.env.UPLOAD_DIR;
    else process.env.UPLOAD_DIR = previousUploadDir;
    rmSync(uploadDir, { recursive: true, force: true });
  });

  it('returns 422 on create and does not persist or index the document', async () => {
    const result = await invoke(findRoute('post', '/'), {
      userId: 'user-1',
      body: {
        title: 'Budget sheet',
        metadata: {
          attachments: [{ url: '/uploads/knowledge/files/far-cell.xlsx', fileName: 'far-cell.xlsx' }],
        },
      },
    });

    expect(result.statusCode).toBe(422);
    expect(result.body).toMatchObject({
      error: 'Spreadsheet exceeds extraction limits',
      code: 'XLSX_EXTRACTION_LIMIT',
      limit: 'rows',
    });
    expect(db.createDocument).not.toHaveBeenCalled();
    expect(db.logAudit).not.toHaveBeenCalled();
    expect(ingestDocument).not.toHaveBeenCalled();
    expect(enqueueRagOutboxEvent).not.toHaveBeenCalled();
  });

  it('returns 422 on update and does not persist or index the document', async () => {
    vi.mocked(canAccessDocument).mockResolvedValue(true);

    const result = await invoke(findRoute('put', '/:id'), {
      userId: 'user-1',
      params: { id: 'doc-1' },
      body: {
        metadata: {
          attachments: [{ url: '/uploads/knowledge/files/far-cell.xlsx', fileName: 'far-cell.xlsx' }],
        },
      },
    });

    expect(result.statusCode).toBe(422);
    expect(result.body).toMatchObject({
      error: 'Spreadsheet exceeds extraction limits',
      code: 'XLSX_EXTRACTION_LIMIT',
    });
    expect(db.updateDocument).not.toHaveBeenCalled();
    expect(db.logAudit).not.toHaveBeenCalled();
    expect(ingestDocument).not.toHaveBeenCalled();
    expect(enqueueRagOutboxEvent).not.toHaveBeenCalled();
  });
});
