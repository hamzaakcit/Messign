/**
 * Hands compiled Email Studio HTML to Builder / Templates without replacing Unlayer mid-edit.
 */

const STORAGE_KEY = 'messign:email-studio-export';

export interface EmailStudioExportPayload {
  html: string;
  subjectLine: string;
  preheaderText?: string;
  plainTextBody?: string;
  qaStatus?: string;
  savedAt: string;
}

/**
 * Stashes production HTML for the engage template form or another consumer.
 */
export function stashEmailStudioExport(
  html: string,
  subjectLine: string,
  extras?: Pick<EmailStudioExportPayload, 'preheaderText' | 'plainTextBody' | 'qaStatus'>,
): void {
  const payload: EmailStudioExportPayload = {
    html,
    subjectLine,
    ...(extras?.preheaderText ? { preheaderText: extras.preheaderText } : {}),
    ...(extras?.plainTextBody ? { plainTextBody: extras.plainTextBody } : {}),
    ...(extras?.qaStatus ? { qaStatus: extras.qaStatus } : {}),
    savedAt: new Date().toISOString(),
  };
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* private mode / quota — export still available via clipboard on the studio page */
  }
}

/**
 * Reads and clears a stashed Email Studio export, if any.
 */
export function takeEmailStudioExport(): EmailStudioExportPayload | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(STORAGE_KEY);
    const parsed = JSON.parse(raw) as EmailStudioExportPayload;
    if (typeof parsed?.html !== 'string' || typeof parsed?.subjectLine !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}
