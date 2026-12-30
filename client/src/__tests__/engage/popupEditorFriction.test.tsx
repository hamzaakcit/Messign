import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PopupNode } from '../../../../sdk/src/popupSchema.js';
import { readRecoverySnapshot } from '../../engage/popupEditor/draftRecovery';
import { PopupEditorShell } from '../../engage/popupEditor/PopupEditorShell';
import { WebsitePopups } from '../../engage/popupEditor/WebsitePopups';
import type { PopupCampaign, PopupVersion, WebsiteInstallation } from '../../engage/websiteApi';

/** PX-19, C1 to C4: a click always shows something, a key never deletes by surprise, and leaving saves. */

const api = vi.hoisted(() => ({ save: vi.fn(), list: vi.fn() }));
vi.mock('../../engage/websiteApi', async () => ({
  ...await vi.importActual<typeof import('../../engage/websiteApi')>('../../engage/websiteApi'),
  savePopupDraft: (...a: unknown[]) => api.save(...a),
  listPopupCampaigns: (...a: unknown[]) => api.list(...a),
}));
vi.mock('../../engage/popupEditor/CampaignResults', () => ({
  CampaignResults: ({ campaign, onClose }: { campaign: PopupCampaign; onClose: () => void }) => <div data-testid="results">Results of {campaign.name}<button onClick={onClose}>Close</button></div>,
}));

const SHOP: WebsiteInstallation = { id: 'inst-1', label: 'Shop', origin: 'https://shop.example.com', environment: 'production', status: 'active', verificationStatus: 'verified' };
function campaign(children: PopupNode[], id = 'camp-1', format: PopupVersion['format'] = 'centered_modal'): PopupCampaign {
  return {
    id, name: `Pop-up ${id}`, status: 'draft', audienceRule: { all: true }, trigger: { type: 'immediate' }, frequencyCaps: {}, scheduledAt: null, endsAt: null,
    createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', current: null, variants: [],
    draft: {
      id: 'draft-1', version: 1, revision: 1, format, designDocument: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children } },
      createdVia: 'manual', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', publishedAt: null, isDraft: true, isCurrent: true,
    },
  } as unknown as PopupCampaign;
}
const wrap = (ui: JSX.Element) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>{ui}</QueryClientProvider>);
const HEADING = (id: string): PopupNode => ({ id, type: 'heading', props: { text: id, level: 2 } });
const FIELD: PopupNode = { id: 'email', type: 'email_field', props: { name: 'email', label: 'Email' } };
const FORM = (...children: PopupNode[]): PopupNode => ({ id: 'form', type: 'form', props: { submitAction: { type: 'submit_form' } }, children });

let onExit: ReturnType<typeof vi.fn>;
async function open(children: PopupNode[], format?: PopupVersion['format']) {
  wrap(<PopupEditorShell installation={SHOP} campaign={campaign(children, 'camp-1', format)} onExit={onExit} onSaved={vi.fn()} />);
  await screen.findByTestId('editor-toolbar');
}
async function select(layer: string) {
  fireEvent.click(screen.getByTestId('tab-layers'));
  fireEvent.click(await screen.findByTestId(`layer-${layer}`));
}
const insert = (type: string) => { fireEvent.click(screen.getByTestId('tab-components')); fireEvent.click(screen.getByTestId(`library-item-${type}`)); };
type Tree = { type: string; children?: Tree[] };
/** What is saved, as types only. */
async function saved(): Promise<unknown> {
  fireEvent.click(screen.getByTestId('toolbar-save'));
  await waitFor(() => expect(api.save).toHaveBeenCalled());
  const shape = (n: Tree): unknown => (n.children ? { [n.type]: n.children.map(shape) } : n.type);
  return shape(api.save.mock.lastCall![2].designDocument.root as Tree);
}

beforeEach(() => {
  localStorage.clear();
  onExit = vi.fn();
  api.list.mockReset();
  api.save.mockReset().mockImplementation(async (_i, _c, input) => ({ ...campaign([]).draft, revision: input.expectedRevision + 1, designDocument: input.designDocument }));
});

describe('a component that does not fit where the click would put it (C1)', () => {
  it('goes right after the block that does not take it, and says so until something else is selected', async () => {
    await open([HEADING('first'), FORM(FIELD), HEADING('last')]);
    await select('email');
    insert('image');
    expect(await screen.findByTestId('library-note')).toHaveTextContent('Image does not fit into the Form, so it is now next to it.');
    expect(screen.getByTestId('properties-type')).toHaveTextContent('Image');
    expect(await saved()).toEqual({ container: ['heading', { form: ['email_field'] }, 'image', 'heading'] });
    fireEvent.mouseDown(within(screen.getByTestId('editor-canvas')).getByText('last'));
    await waitFor(() => expect(screen.getByTestId('properties-type')).toHaveTextContent('Heading'));
    expect(screen.queryByTestId('library-note')).toBeNull();
  });

  it('stays in the step that is open', async () => {
    await open([{ id: 'one', type: 'step', props: {}, children: [FORM(FIELD)] }, { id: 'two', type: 'step', props: {}, children: [HEADING('h')] }], 'multi_step');
    await select('email');
    insert('countdown');
    await screen.findByTestId('library-note');
    expect(await saved()).toEqual({ container: [{ step: [{ form: ['email_field'] }, 'countdown'] }, { step: ['heading'] }] });
  });

  it('goes next to a carousel, which takes pictures only', async () => {
    await open([{ id: 'c', type: 'carousel', props: {}, children: [{ id: 'pic', type: 'image', props: { src: '', alt: '' } }] }, HEADING('last')]);
    await select('pic');
    insert('text');
    expect(await screen.findByTestId('library-note')).toHaveTextContent('Text does not fit into the Carousel, so it is now next to it.');
    expect(await saved()).toEqual({ container: [{ carousel: ['image'] }, 'text', 'heading'] });
  });

  it('is not said of a step progress, which always goes above the steps', async () => {
    await open([{ id: 'one', type: 'step', props: {}, children: [FORM(FIELD)] }], 'multi_step');
    await select('email');
    insert('step_progress');
    expect(await saved()).toEqual({ container: ['step_progress', { step: [{ form: ['email_field'] }] }] });
    expect(screen.queryByTestId('library-note')).toBeNull();
  });

  it('that fits is added as before, without a word', async () => {
    await open([HEADING('first'), FORM(FIELD), HEADING('last')]);
    await select('email');
    insert('button');
    expect(await saved()).toEqual({ container: ['heading', { form: ['email_field', 'button'] }, 'heading'] });
    expect(screen.queryByTestId('library-note')).toBeNull();
  });

  it('says that the pop-up is full when nothing around takes it', async () => {
    await open(Array.from({ length: 30 }, (_, i) => HEADING(`h${i}`)));
    await select('h3');
    insert('text');
    expect(await screen.findByTestId('library-note')).toHaveTextContent('Text was not added: there is no room left in this pop-up. Delete something first.');
    expect(screen.getByTestId('toolbar-undo')).toBeDisabled();
  });
});

describe('Results in a long list (C2)', () => {
  const scrolled = vi.fn();
  let top = 0;
  beforeEach(() => {
    scrolled.mockReset();
    Element.prototype.scrollIntoView = scrolled;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => ({ top }) as DOMRect);
    api.list.mockResolvedValue(['a', 'b', 'c'].map((id) => campaign([], id)));
  });
  afterEach(() => { vi.restoreAllMocks(); delete (Element.prototype as Partial<Element>).scrollIntoView; });

  it('open under their own pop-up, one at a time, and close with the same button', async () => {
    wrap(<WebsitePopups installation={SHOP} />);
    const button = (id: string) => screen.getByTestId(`popup-results-open-${id}`);
    const under = (id: string) => within(screen.getByTestId(`popup-row-${id}`).parentElement!).queryByTestId('results');
    fireEvent.click(await screen.findByTestId('popup-results-open-b'));
    expect(under('b')).toHaveTextContent('Results of Pop-up b');
    expect(button('b')).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(button('c'));
    expect(under('b')).toBeNull();
    expect(under('c')).toHaveTextContent('Results of Pop-up c');
    fireEvent.click(button('c'));
    expect(screen.queryByTestId('results')).toBeNull();
    expect(button('c')).toHaveAttribute('aria-expanded', 'false');
  });

  it.each([[100, 0], [700, 1], [-50, 1]])('a row at %i px of 768 is brought up %i times', async (at, times) => {
    top = at;
    wrap(<WebsitePopups installation={SHOP} />);
    fireEvent.click(await screen.findByTestId('popup-results-open-c'));
    expect(scrolled).toHaveBeenCalledTimes(times);
  });
});

describe('Backspace and Delete (C3)', () => {
  it.each(['Backspace', 'Delete'])('%s in a tick box or a color box leaves the component alone, and undo works there', async (key) => {
    await open([{ id: 'b', type: 'button', props: { label: 'Go', action: { type: 'close' } } }]);
    await select('b');
    for (const id of ['prop-button-fullWidth', 'prop-button-background']) {
      const box = await screen.findByTestId(id);
      box.focus();
      fireEvent.keyDown(box, { key });
      expect(screen.getByTestId('layer-b')).toBeInTheDocument();
    }
    const tick = screen.getByTestId('prop-button-fullWidth');
    fireEvent.click(tick);
    await waitFor(() => expect(tick).toBeChecked());
    tick.focus();
    fireEvent.keyDown(tick, { key: 'z', ctrlKey: true });
    await waitFor(() => expect(tick).not.toBeChecked());
    tick.blur();
    fireEvent.keyDown(window, { key });
    await waitFor(() => expect(screen.queryByTestId('layer-b')).toBeNull());
  });
});

describe('leaving the editor (C4)', () => {
  const leave = () => fireEvent.click(screen.getByTestId('toolbar-exit'));
  const later = () => {
    let done!: () => void; let fail!: () => void;
    api.save.mockImplementationOnce((_i, _c, input) => new Promise((resolve, reject) => {
      done = () => resolve({ ...campaign([]).draft, revision: 2, designDocument: input.designDocument });
      fail = () => reject(new Error('Server is away'));
    }));
    return { done: () => act(async () => { done(); }), fail: () => act(async () => { fail(); }) };
  };

  it('saves at once and closes when that is done', async () => {
    const save = later();
    await open([HEADING('h')]);
    insert('text');
    leave();
    expect(await screen.findByTestId('popup-discard-guard')).toHaveTextContent('Saving your changes…');
    await waitFor(() => expect(api.save).toHaveBeenCalledOnce());
    expect(onExit).not.toHaveBeenCalled();
    await save.done();
    expect(onExit).toHaveBeenCalledOnce();
  });

  it('asks only when they cannot be saved, and closes by itself when a later try works', async () => {
    const save = later();
    await open([HEADING('h')]);
    insert('text');
    leave();
    await waitFor(() => expect(api.save).toHaveBeenCalledOnce());
    await save.fail();
    const guard = screen.getByTestId('popup-discard-guard');
    expect(guard).toHaveTextContent('Discard unsaved changes?');
    expect(guard).toHaveTextContent('Your last changes could not be saved.');
    expect(onExit).not.toHaveBeenCalled();
    leave();
    await waitFor(() => expect(onExit).toHaveBeenCalledOnce());
  });

  it('does not start a second save next to one that is running', async () => {
    const save = later();
    await open([HEADING('h')]);
    insert('text');
    fireEvent.click(screen.getByTestId('toolbar-save'));
    await waitFor(() => expect(api.save).toHaveBeenCalledOnce());
    leave();
    await save.done();
    expect(onExit).toHaveBeenCalledOnce();
    expect(api.save).toHaveBeenCalledOnce();
  });

  it.each([['Keep editing', () => fireEvent.click(screen.getByTestId('popup-keep-editing'))], ['another edit', () => insert('divider')]])('%s stays, also after the save', async (_name, stay) => {
    const save = later();
    await open([HEADING('h')]);
    insert('text');
    leave();
    await waitFor(() => expect(api.save).toHaveBeenCalledOnce());
    stay();
    expect(screen.queryByTestId('popup-discard-guard')).toBeNull();
    await save.done();
    expect(onExit).not.toHaveBeenCalled();
  });

  it('without waiting keeps a copy to offer back', async () => {
    later();
    await open([HEADING('h')]);
    insert('text');
    leave();
    await waitFor(() => expect(api.save).toHaveBeenCalledOnce());
    expect(screen.getByTestId('popup-discard')).toHaveTextContent('Leave now');
    fireEvent.click(screen.getByTestId('popup-discard'));
    expect(onExit).toHaveBeenCalledOnce();
    expect(readRecoverySnapshot('camp-1')).not.toBeNull();
  });

  it('a save that fails after the editor closed is not tried again', async () => {
    const save = later();
    const { unmount } = wrap(<PopupEditorShell installation={SHOP} campaign={campaign([HEADING('h')])} onExit={onExit} onSaved={vi.fn()} />);
    await screen.findByTestId('editor-toolbar');
    insert('text');
    leave();
    await waitFor(() => expect(api.save).toHaveBeenCalledOnce());
    vi.useFakeTimers();
    try {
      unmount();
      await save.fail();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(api.save).toHaveBeenCalledOnce();
    } finally { vi.useRealTimers(); }
  });
});
