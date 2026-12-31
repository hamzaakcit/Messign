import { useRef } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronRight, FileText, Globe, UserPlus, X, type LucideIcon } from 'lucide-react';

/** The three ways people come into Messign (LW-03). Each leads to a screen that exists. */
export function AddPeople({ open, onClose, onFile, onOne, onWebsite }: {
  open: boolean; onClose: () => void; onFile: () => void; onOne: () => void; onWebsite: () => void;
}): JSX.Element {
  const ways: Array<{ id: string; icon: LucideIcon; title: string; text: string; go: () => void }> = [
    { id: 'file', icon: FileText, title: 'From a file', text: 'Export your customers from your store', go: onFile },
    { id: 'one', icon: UserPlus, title: 'One by one', text: 'For a few people you already know', go: onOne },
    { id: 'website', icon: Globe, title: 'From your website', text: 'A pop-up asks your visitors', go: onWebsite },
  ];
  /** The next screen takes the focus then, not the button that opened this. */
  const chosen = useRef(false);
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="lw-shade" />
        <Dialog.Content className="lw-dialog" aria-describedby={undefined} data-testid="add-people" onCloseAutoFocus={(e) => { if (chosen.current) e.preventDefault(); chosen.current = false; }}>
          <Dialog.Title>Add people</Dialog.Title>
          <ul>
            {ways.map((w) => (
              <li key={w.id}>
                <button type="button" onClick={() => { chosen.current = true; onClose(); w.go(); }} data-testid={`add-${w.id}`}>
                  <span className="lw-dialog-icon" aria-hidden><w.icon size={21} strokeWidth={1.9} /></span>
                  <span><b>{w.title}</b><small>{w.text}</small></span>
                  <ChevronRight size={19} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <Dialog.Close className="lw-dialog-close" aria-label="Close"><X size={20} aria-hidden /></Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
