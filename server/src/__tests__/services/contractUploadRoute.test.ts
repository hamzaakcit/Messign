import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import { basename, dirname, join } from 'path';

const fs = vi.hoisted(() => ({ writeFile: vi.fn(async () => undefined), mkdir: vi.fn(async () => undefined) }));
const dal = vi.hoisted(() => ({ getContractById: vi.fn(), updateContract: vi.fn(async () => ({ ok: true })) }));
vi.mock('fs/promises', async (original) => ({ ...(await original<typeof import('fs/promises')>()), ...fs }));
vi.mock('../../dal/contracts/contracts.js', () => dal);
vi.mock('../../services/pdfTextExtractor.js', () => ({ extractTextFromFile: vi.fn(async () => '') }));

const ID = '3f0c1d9e-7b1a-4a53-9f0e-0c6b2a1d4e55';
const folder = join(process.cwd(), 'uploads', 'contracts');
let server: Server;
let base: string;

beforeAll(async () => {
  const router = (await import('../../routes/contracts/contracts.js')).default;
  const app = express();
  app.use((req, _res, next) => {
    Object.assign(req, { organizationId: 'org-1', reimbursementUser: { id: 'user-1', role: 'admin' } });
    next();
  });
  app.use('/', router);
  server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => { server.close(); });
beforeEach(() => { vi.clearAllMocks(); });

function upload(id: string) {
  const form = new FormData();
  form.append('document', new Blob(['terms'], { type: 'text/plain' }), 'terms.txt');
  return fetch(`${base}/${id}/upload-document`, { method: 'POST', body: form });
}

describe('contract document upload', () => {
  it('writes nothing for an id that is not a stored contract', async () => {
    dal.getContractById.mockResolvedValue(null);
    expect((await upload(encodeURIComponent('../../elsewhere'))).status).toBe(404);
    dal.getContractById.mockRejectedValue(new Error('invalid input syntax for type uuid'));
    expect((await upload(encodeURIComponent('../../elsewhere'))).status).toBe(400);
    expect(fs.writeFile).not.toHaveBeenCalled();
  });

  it('names the file after the stored contract, inside the contracts folder', async () => {
    dal.getContractById.mockResolvedValue({ id: ID });
    expect((await upload(ID.toUpperCase())).status).toBe(201);
    const written = String((fs.writeFile.mock.calls[0] as unknown[])[0]);
    expect(dirname(written)).toBe(folder);
    expect(basename(written).startsWith(`${ID}_`)).toBe(true);
  });
});
