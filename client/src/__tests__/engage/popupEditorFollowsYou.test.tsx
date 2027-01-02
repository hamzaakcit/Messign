import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PopupNode } from '../../../../sdk/src/popupSchema.js';
import { PopupEditorShell } from '../../engage/popupEditor/PopupEditorShell';
import { PROPERTY_REGISTRY } from '../../engage/popupEditor/propertyRegistry';
import { responsiveFieldsFor } from '../../engage/popupEditor/responsiveFields';
import type { PopupCampaign, PopupVersion, WebsiteInstallation } from '../../engage/websiteApi';

/** PX-19, C5 to C8: the design shows what you set while you set it, only settings that do something are offered, and a step can be handled by touch. */

const api = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock('../../engage/websiteApi', async () => ({
  ...await vi.importActual<typeof import('../../engage/websiteApi')>('../../engage/websiteApi'),
  savePopupDraft: (...a: unknown[]) => api.save(...a),
}));

const SHOP: WebsiteInstallation = { id: 'inst-1', label: 'Shop', origin: 'https://shop.example.com', environment: 'production', status: 'active', verificationStatus: 'verified' };
function campaign(children: PopupNode[], format: PopupVersion['format']): PopupCampaign {
  return {
    id: 'camp-1', name: 'Pop-up', status: 'draft', audienceRule: { all: true }, trigger: { type: 'immediate' }, frequencyCaps: {}, scheduledAt: null, endsAt: null,
    createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', current: null, variants: [],
    draft: {
      id: 'draft-1', version: 1, revision: 1, format, designDocument: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children } },
      createdVia: 'manual', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', publishedAt: null, isDraft: true, isCurrent: true,
    },
  } as unknown as PopupCampaign;
}
async function open(children: PopupNode[], format: PopupVersion['format'] = 'centered_modal') {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <PopupEditorShell installation={SHOP} campaign={campaign(children, format)} onExit={vi.fn()} onSaved={vi.fn()} />
    </QueryClientProvider>,
  );
  await screen.findByTestId('editor-toolbar');
  fireEvent.click(screen.getByTestId('tab-layers'));
}
const select = async (layer: string): Promise<void> => { fireEvent.click(await screen.findByTestId(`layer-${layer}`)); };
const canvas = () => within(screen.getByTestId('editor-canvas'));
/** As a person does it: into the field, letter by letter. */
function type(testId: string, ...states: string[]): HTMLElement {
  const field = screen.getByTestId(testId);
  field.focus();
  for (const value of states) fireEvent.change(field, { target: { value } });
  return field;
}
const HEADING = (id: string, props: Record<string, unknown> = {}): PopupNode => ({ id, type: 'heading', props: { text: id, level: 2, ...props } });
const STEP = (id: string, ...children: PopupNode[]): PopupNode => ({ id, type: 'step', props: { title: 'Step' }, children });

beforeEach(() => {
  localStorage.clear();
  api.save.mockReset().mockImplementation(async (_i, _c, input) => ({ ...campaign([], 'centered_modal').draft, revision: input.expectedRevision + 1, designDocument: input.designDocument }));
});

describe('the view of the design and the phone settings are one switch (C5)', () => {
  it('follows both ways, and a phone setting is in sight at once', async () => {
    await open([HEADING('Hello')]);
    await select('Hello');
    expect(screen.queryByTestId('every-screen-note')).toBeNull();
    fireEvent.click(screen.getByTestId('responsive-breakpoint-mobile'));
    expect(screen.getByTestId('simulated-page')).toHaveAttribute('data-viewport', 'mobile');
    expect(screen.getByTestId('viewport-mobile')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('every-screen-note')).toHaveTextContent('These settings count on every screen. Those for mobile only are under Responsive, below.');
    type('responsive-mobile-fontSize', '4', '40');
    await waitFor(() => expect(canvas().getByText('Hello')).toHaveStyle({ fontSize: '40px' }));
    fireEvent.click(screen.getByTestId('viewport-tablet'));
    expect(screen.getByTestId('responsive-overrides-tablet')).toBeInTheDocument();
    await waitFor(() => expect(canvas().getByText('Hello')).not.toHaveStyle({ fontSize: '40px' }));
  });
});

describe('only phone settings that do something (C6)', () => {
  const offered = (): string[] => ['hidden', 'align', 'fontSize', 'padding', 'widthPercent'].filter((f) => screen.queryByTestId(`responsive-mobile-${f}`));

  it('leaves out the rest, but keeps one that was set before, so that it can be taken back', async () => {
    await open([{ id: 'line', type: 'divider', props: {} }, { id: 'old', type: 'divider', props: {}, responsive: { mobile: { fontSize: 40 } } } as PopupNode, { id: 'gap', type: 'spacer', props: { height: 20 } }]);
    await select('line');
    fireEvent.click(screen.getByTestId('responsive-breakpoint-mobile'));
    expect(offered()).toEqual(['hidden', 'widthPercent']);
    await select('gap');
    expect(offered()).toEqual(['hidden']);
    await select('old');
    expect(offered()).toEqual(['hidden', 'fontSize', 'widthPercent']);
    fireEvent.click(screen.getByLabelText('Reset Font size (px) to default'));
    await waitFor(() => expect(offered()).toEqual(['hidden', 'widthPercent']));
  });

  it('goes by what the component is at the moment', () => {
    expect(responsiveFieldsFor('button', {}, false)).not.toContain('align');
    expect(responsiveFieldsFor('button', { fullWidth: true }, false)).toContain('align');
    expect(responsiveFieldsFor('image', {}, false)).toEqual(['padding', 'widthPercent']);
    expect(responsiveFieldsFor('image', { fill: true }, false)).toEqual([]);
    expect(responsiveFieldsFor('image', {}, true)).toEqual([]);
    expect(responsiveFieldsFor('text', { variant: 'badge' }, false)).not.toContain('align');
    expect(responsiveFieldsFor('icon', {}, false)).not.toContain('fontSize');
    expect(responsiveFieldsFor('icon', { text: 'Fast' }, false)).toContain('fontSize');
  });

  it('shows the size the text has in the design, and not a number of its own', async () => {
    await open([HEADING('Hello', { fontSize: 30, align: 'center' })]);
    await select('Hello');
    fireEvent.click(screen.getByTestId('responsive-breakpoint-mobile'));
    await waitFor(() => expect(screen.getByTestId('responsive-mobile-fontSize')).toHaveValue(30));
    expect(screen.getByTestId('responsive-mobile-align-center')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('responsive-mobile-widthPercent')).toHaveValue(null);
    expect(screen.getByTestId('responsive-mobile-widthPercent')).toHaveAttribute('placeholder', 'Automatic');
  });

  it('can make something 100% wide, which was taken for "no change"', async () => {
    await open([{ id: 'go', type: 'button', props: { label: 'Go', action: { type: 'close' } } }]);
    await select('go');
    fireEvent.click(screen.getByTestId('responsive-breakpoint-mobile'));
    type('responsive-mobile-widthPercent', '100').blur();
    await waitFor(() => expect(canvas().getByText('Go')).toHaveStyle({ width: '100%' }));
  });

  it('knows that a first-level heading is larger', () => {
    const size = (kind: string, props: Record<string, unknown>) => PROPERTY_REGISTRY[kind]!.find((f) => f.key === 'fontSize')!.defaultFor!(props);
    expect([1, 2, 3, 4].map((level) => size('heading', { level }))).toEqual([32, 24, 19, 16]);
    expect([undefined, 'eyebrow', 'badge', 'small'].map((variant) => size('text', { variant }))).toEqual([16, 13, 13, 12]);
  });
});

describe('the design follows what you type (C7)', () => {
  it('with every letter, and one undo takes back the whole visit to the field', async () => {
    await open([HEADING('Hello')]);
    await select('Hello');
    const field = type('prop-heading-text', 'Hello y', 'Hello yo', 'Hello you');
    expect(canvas().getByText('Hello you')).toBeInTheDocument(); // without leaving the field
    field.blur();
    type('prop-heading-text', 'Hello you!', 'Hello you!!').blur();
    fireEvent.click(screen.getByTestId('toolbar-undo'));
    expect(canvas().getByText('Hello you')).toBeInTheDocument();
    expect(field).toHaveValue('Hello you');
    fireEvent.click(screen.getByTestId('toolbar-undo'));
    expect(canvas().getByText('Hello')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('toolbar-undo')).toBeDisabled());
  });

  it('keeps two fields apart, also when nothing was left in between', async () => {
    await open([HEADING('Hello')]);
    await select('Hello');
    fireEvent.change(screen.getByTestId('prop-heading-text'), { target: { value: 'New' } });
    fireEvent.change(screen.getByTestId('prop-heading-fontSize'), { target: { value: '50' } });
    expect(canvas().getByText('New')).toHaveStyle({ fontSize: '50px' });
    fireEvent.click(screen.getByTestId('toolbar-undo'));
    expect(canvas().getByText('New')).not.toHaveStyle({ fontSize: '50px' });
  });

  it('shows the last whole text, and not its last letter, while the field is not valid', async () => {
    await open([{ id: 'code', type: 'coupon_code', props: { code: 'SAVE10' } }]);
    await select('code');
    const field = type('prop-coupon_code-code', 'SAVE', 'S');
    expect(canvas().getByText('S')).toBeInTheDocument();
    fireEvent.change(field, { target: { value: '' } });
    expect(canvas().getByText('SAVE10')).toBeInTheDocument();
    expect(field).toHaveValue(''); // the person is still typing
    fireEvent.change(field, { target: { value: 'NEW' } });
    expect(canvas().getByText('NEW')).toBeInTheDocument();
    fireEvent.change(field, { target: { value: 'NEW !' } });
    fireEvent.blur(field);
    expect(canvas().getByText('SAVE10')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Letters, numbers, underscores');
  });

  it('a number that is not finished changes nothing, and an emptied box gets its number back', async () => {
    await open([HEADING('Hello', { fontSize: 24 })]);
    await select('Hello');
    const field = type('prop-heading-fontSize', '', '3');
    expect(canvas().getByText('Hello')).toHaveStyle({ fontSize: '24px' });
    fireEvent.change(field, { target: { value: '36' } });
    expect(canvas().getByText('Hello')).toHaveStyle({ fontSize: '36px' });
    fireEvent.change(field, { target: { value: '' } });
    fireEvent.blur(field);
    expect(field).toHaveValue(24);
    expect(canvas().getByText('Hello')).toHaveStyle({ fontSize: '24px' });
    type('prop-heading-fontSize', '500');
    fireEvent.blur(field);
    expect(field).toHaveValue(96);
  });

  it('a double click on words opens them, all marked', async () => {
    await open([HEADING('Hello'), { id: 'go', type: 'button', props: { label: 'Go', action: { type: 'close' } } }, { id: 'line', type: 'divider', props: {} }]);
    for (const [words, field] of [['Hello', 'prop-heading-text'], ['Go', 'prop-button-label']] as const) {
      const el = canvas().getByText(words);
      fireEvent.mouseDown(el);
      await screen.findByTestId(field);
      fireEvent.doubleClick(el);
      const input = screen.getByTestId(field) as HTMLInputElement;
      expect(input).toHaveFocus();
      expect([input.selectionStart, input.selectionEnd]).toEqual([0, words.length]);
    }
    const line = screen.getByTestId('editor-canvas').querySelector('hr')!;
    fireEvent.mouseDown(line);
    await waitFor(() => expect(screen.getByTestId('properties-type')).toHaveTextContent('Divider'));
    fireEvent.doubleClick(line); // nothing to write in it, and nothing goes wrong
  });
});

describe('steps without a mouse (C8)', () => {
  const ask = (): HTMLElement | null => screen.queryByTestId('step-delete-guard');

  it('the open step has its buttons in sight, large enough for a finger', async () => {
    await open([STEP('s1', HEADING('one')), STEP('s2', HEADING('two'))], 'multi_step');
    const tools = () => within(screen.getByTestId('step-strip')).getAllByRole('button').map((b) => b.getAttribute('aria-label')).filter((l) => /Move|Duplicate|Delete/.test(l ?? ''));
    await waitFor(() => expect(tools()).toEqual(['Move Step 1 earlier', 'Move Step 1 later', 'Duplicate Step 1', 'Delete Step 1']));
    fireEvent.click(within(screen.getByTestId('step-strip')).getByText('Step 2'));
    expect(tools()).toEqual(['Move Step 2 earlier', 'Move Step 2 later', 'Duplicate Step 2', 'Delete Step 2']);
    expect(screen.getByLabelText('Delete Step 2').className).toMatch(/\bh-8 w-8\b/);
    expect(screen.getByLabelText('Delete Step 2').className).not.toMatch(/opacity-0/);
  });

  it('asks before a step with something in it goes, from wherever it is deleted', async () => {
    await open([STEP('s1', HEADING('one')), STEP('s2', HEADING('two'))], 'multi_step');
    await select('s2');
    const ways: Array<() => void> = [
      () => fireEvent.click(screen.getByLabelText('Delete component')),
      () => fireEvent.keyDown(window, { key: 'Backspace' }),
      () => { fireEvent.click(within(screen.getByTestId('step-strip')).getByText('Step 2')); fireEvent.click(screen.getByLabelText('Delete Step 2')); },
    ];
    for (const way of ways) {
      way();
      expect(ask()).toHaveTextContent('Delete Step 2 and everything in it?');
      expect(screen.getByTestId('step-delete-keep')).toHaveFocus();
      fireEvent.click(screen.getByTestId('step-delete-keep'));
      expect(ask()).toBeNull();
    }
    expect(screen.getByTestId('step-strip-tab-s2')).toBeInTheDocument();
    ways[0]!();
    fireEvent.keyDown(screen.getByTestId('step-delete-keep'), { key: 'Escape' });
    expect(ask()).toBeNull();
    ways[0]!();
    fireEvent.click(screen.getByTestId('step-delete-confirm'));
    await waitFor(() => expect(screen.queryByTestId('step-strip-tab-s2')).toBeNull());
    expect(ask()).toBeNull();
  });

  it('does not ask for an empty step, nor for what is in a step', async () => {
    await open([STEP('s1', HEADING('one')), STEP('s2')], 'multi_step');
    await select('one');
    fireEvent.keyDown(window, { key: 'Delete' });
    await waitFor(() => expect(screen.queryByTestId('layer-one')).toBeNull());
    await select('s2');
    fireEvent.click(screen.getByLabelText('Delete component'));
    await waitFor(() => expect(screen.queryByTestId('step-strip-tab-s2')).toBeNull());
    expect(ask()).toBeNull();
  });
});
