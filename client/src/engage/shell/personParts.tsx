import type { CSSProperties } from 'react';
import { AlertTriangle, Ban, Check, Clock, MailX, type LucideIcon } from 'lucide-react';
import type { PersonStatus } from '../customersApi';

export const STATUS_ICON: Record<PersonStatus, LucideIcon> = { yes: Check, ask: Clock, no: Ban, bad: AlertTriangle, none: MailX };

export const FACES = ['#e7def3', '#dfe6fb', '#f5e2e6', '#e0eee6'] as const;

/** Two letters in a circle; always the same color for the same person. */
export function Face({ id, name }: { id: string; name: string | null }): JSX.Element {
  const words = (name ?? '').trim().split(/\s+/).filter((w) => /^[\p{L}\d]/u.test(w));
  const letters = words.length > 1 ? words[0]!.charAt(0) + words[words.length - 1]!.charAt(0) : (words[0] ?? '').charAt(0);
  return <span className="lw-face" style={{ '--lw-face': FACES[id.charCodeAt(id.length - 1) % FACES.length] } as CSSProperties} aria-hidden>{letters.toLocaleUpperCase('tr')}</span>;
}
