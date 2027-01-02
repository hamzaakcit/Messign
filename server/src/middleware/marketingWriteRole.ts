import type { NextFunction, Response } from 'express';
import { APPROVER_ROLES } from '../services/marketing/approvalRole.js';
import type { ReimbursementRequest } from './reimbursementAuth.js';

const READ_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Only a manager or admin changes anything through the Company-OS marketing API; everybody else in the organization may
 * read. Mounted once, ahead of every marketing router, and decided by method: a route added later is closed to other
 * roles without anyone remembering to close it. Must run after `reimbursementAuth`.
 */
export function marketingWriteRole(req: ReimbursementRequest, res: Response, next: NextFunction): void {
  const role = req.reimbursementUser?.role;
  if (READ_METHODS.has(req.method) || (role && (APPROVER_ROLES as readonly string[]).includes(role))) {
    next();
    return;
  }
  res.status(403).json({ error: 'Only a manager or admin can make changes in Marketing.' });
}
