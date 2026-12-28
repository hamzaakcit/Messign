import { useState, type CSSProperties } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { POPUP_FONTS } from '../../../sdk/src/popupLook';
import { getBrandLook, readBrandLook, saveBrandLook, type BrandLook } from './websiteApi';
import { ImagePropertyField } from './popupEditor/propertyControls';
import { Button, Card, ErrorLine, Field, Select } from './ui';

/** PX-03 (ADR-041): the look of one website, proposed from the site and saved by a person. New pop-ups start with it. */

export const brandLookKey = (id: string): string[] => ['engage', 'website', 'brand-look', id];

const START: BrandLook = {
  background: '#ffffff', text: '#1c1917', accent: '#312e81', button: '#312e81', buttonText: '#ffffff',
  corners: 'soft', font: 'modern', logoUrl: null, iconUrl: null,
};
const CORNER_PX: Record<BrandLook['corners'], { panel: number; button: number }> = { square: { panel: 0, button: 0 }, soft: { panel: 12, button: 8 }, round: { panel: 24, button: 24 } };
const COLORS: Array<{ key: 'background' | 'text' | 'accent' | 'button' | 'buttonText'; label: string }> = [
  { key: 'background', label: 'Background' }, { key: 'text', label: 'Text' }, { key: 'accent', label: 'Main color' },
  { key: 'button', label: 'Button' }, { key: 'buttonText', label: 'Button text' },
];

function luminance(color: string): number {
  const part = (at: number): number => { const c = parseInt(color.slice(at, at + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * part(1) + 0.7152 * part(3) + 0.0722 * part(5);
}
/** The same rule as the server's (popupDress.ts): text that cannot be read becomes black or white. */
function readable(color: string, ground: string): string {
  const ratio = (a: string): number => { const [x, y] = [luminance(a), luminance(ground)].sort((p, q) => p - q) as [number, number]; return (y + 0.05) / (x + 0.05); };
  return ratio(color) >= 4.5 ? color : ratio('#000000') >= ratio('#ffffff') ? '#000000' : '#ffffff';
}

function LookPreview({ look }: { look: BrandLook }): JSX.Element {
  const corner = CORNER_PX[look.corners];
  const panel: CSSProperties = { background: look.background, color: readable(look.text, look.background), borderRadius: corner.panel, fontFamily: POPUP_FONTS[look.font] };
  return (
    <div className="flex items-start justify-center self-start rounded-md bg-app-muted/15 p-4" data-testid="look-preview">
      <div style={panel} className="w-full max-w-xs overflow-hidden text-center shadow-lg">
        <div style={{ background: look.accent, color: readable('#ffffff', look.accent) }} className="py-4 text-4xl font-extrabold">10%</div>
        <div className="p-5">
          {look.logoUrl && <img src={look.logoUrl} alt="Your logo" className="mx-auto mb-3 h-10 max-w-full object-contain" />}
          <p className="text-lg font-bold">For your first order</p>
          <p className="mb-4 mt-1 text-sm">This is how a new pop-up starts.</p>
          <span style={{ background: look.button, color: readable(look.buttonText, look.button), borderRadius: corner.button }} className="block py-2.5 text-sm font-bold">Shop now</span>
        </div>
      </div>
    </div>
  );
}

const errorCode = (error: unknown): string | undefined => (error as { body?: { code?: string } } | null)?.body?.code;
const READ_ERROR: Record<string, string> = {
  site_unreadable: 'Messign could not read this website. It may block automatic visits. You can fill in the look by hand.',
  verification_required: 'Prove you own the domain first (step 1). You can also fill in the look by hand.',
  not_active: 'Turn the website on first (step 3). You can also fill in the look by hand.',
  rate_limited: 'The website was read a few times just now. Wait a minute and try again.',
};

export function WebsiteLook({ id }: { id: string }): JSX.Element {
  const qc = useQueryClient();
  const saved = useQuery({ queryKey: brandLookKey(id), queryFn: () => getBrandLook(id) });
  const [draft, setDraft] = useState<BrandLook | null>(null);
  const read = useMutation({ mutationFn: () => readBrandLook(id), onSuccess: (r) => setDraft(r.look) });
  const save = useMutation({
    mutationFn: (look: BrandLook | null) => saveBrandLook(id, look),
    onSuccess: (look) => { qc.setQueryData(brandLookKey(id), look); setDraft(null); read.reset(); },
  });
  const look = draft ?? saved.data ?? null;
  const set = (change: Partial<BrandLook>): void => { save.reset(); setDraft({ ...(look ?? START), ...change }); };
  const readCode = errorCode(read.error);
  const found = read.data?.found;

  return (
    <Card title="Your look (optional)" actions={<span className="text-xs text-app-muted" data-testid="look-state">{draft ? 'Not saved' : saved.data ? 'Saved' : 'Not set'}</span>}>
      <div className="space-y-3" data-testid="setup-look">
        <p className="text-sm text-app-text">New pop-ups start with these colors, font and logo, and new push campaigns with your icon. Pop-ups you already made do not change.</p>
        <ErrorLine error={saved.error} />
        <div className="flex flex-wrap gap-2">
          <Button kind={look ? 'secondary' : 'primary'} onClick={() => read.mutate()} disabled={read.isPending || saved.isPending} testId="look-read">
            {read.isPending ? 'Reading your website…' : 'Read it from my website'}
          </Button>
          {!look && !saved.isPending && <Button onClick={() => set({})} testId="look-manual">Fill it in by hand</Button>}
        </div>
        <ErrorLine error={readCode && READ_ERROR[readCode] ? new Error(READ_ERROR[readCode]) : read.error} />
        {draft && found && (
          <p role="status" className="text-sm text-app-muted" data-testid="look-found">
            {found.colors ? 'This is a guess from your home page. Check it and change what is not right.' : 'Your home page does not say much about its colors. Choose them here.'}
            {!found.logo && ' No logo was found: add one if you like.'}
          </p>
        )}
        {look && (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {COLORS.map(({ key, label }) => (
                  <Field key={key} label={label}>
                    <input type="color" value={look[key]} onChange={(e) => set({ [key]: e.target.value })} data-testid={`look-${key}`} className="h-9 w-full cursor-pointer rounded-md border border-app-border bg-transparent p-1" />
                  </Field>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Font">
                  <Select value={look.font} onChange={(font) => set({ font })} testId="look-font" options={[
                    { value: 'modern', label: 'Modern' }, { value: 'elegant', label: 'Elegant' }, { value: 'friendly', label: 'Friendly' }, { value: 'condensed', label: 'Condensed' }]} />
                </Field>
                <Field label="Corners">
                  <Select value={look.corners} onChange={(corners) => set({ corners })} testId="look-corners" options={[
                    { value: 'square', label: 'Square' }, { value: 'soft', label: 'Soft' }, { value: 'round', label: 'Round' }]} />
                </Field>
              </div>
              <p className="text-xs text-app-muted">These are four fonts every device already has. Choose the one closest to yours.</p>
              <ImagePropertyField label="Logo, shown at the top of centered pop-ups" value={look.logoUrl ?? ''} installationId={id}
                onCommit={(v) => set({ logoUrl: v || null })} onReset={look.logoUrl ? () => set({ logoUrl: null }) : undefined} testId="look-logo" />
              <ImagePropertyField label="Icon for push notifications (square)" value={look.iconUrl ?? ''} installationId={id}
                onCommit={(v) => set({ iconUrl: v || null })} onReset={look.iconUrl ? () => set({ iconUrl: null }) : undefined} testId="look-icon" />
            </div>
            <LookPreview look={look} />
          </div>
        )}
        <ErrorLine error={save.error} />
        {look && (
          <div className="flex flex-wrap gap-2">
            <Button kind="primary" onClick={() => save.mutate(look)} disabled={!draft || save.isPending} testId="look-save">{save.isPending ? 'Saving…' : 'Save this look'}</Button>
            {draft && <Button onClick={() => { setDraft(null); read.reset(); }} disabled={save.isPending} testId="look-undo">Discard changes</Button>}
            {!draft && saved.data && <Button onClick={() => save.mutate(null)} disabled={save.isPending} testId="look-forget">Remove this look</Button>}
          </div>
        )}
      </div>
    </Card>
  );
}
