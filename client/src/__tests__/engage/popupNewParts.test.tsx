import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Editor, Frame, useEditor } from '@craftjs/core';
import { CRAFT_RESOLVER } from '../../engage/popupEditor/craftComponents';
import { craftNodesToPopupDocument, popupDocumentToCraftNodes, type CraftSerializedNodes } from '../../engage/popupEditor/craftSchema';
import { ComponentLibraryPanel, insertComponent } from '../../engage/popupEditor/ComponentLibraryPanel';
import { LIBRARY_ITEMS } from '../../engage/popupEditor/componentLibrary';
import { FormatCanvas } from '../../engage/popupEditor/FormatCanvas';
import { PropertiesPanel } from '../../engage/popupEditor/PropertiesPanel';
import { PROPERTY_REGISTRY } from '../../engage/popupEditor/propertyRegistry';
import { withFirstStep } from '../../engage/popupEditor/addStep';
import { checkDesign } from '../../engage/popupEditor/designCheck';
import { POPUP_ICON_NAMES, validatePopupDesign } from '../../../../server/src/engage/website/popupSchema';
import { POPUP_ICONS } from '../../../../sdk/src/popupIcons';
import { renderNode } from '../../../../sdk/src/popupRender';
import { CONTAINER_TYPES, LEAF_TYPES, parsePopupDesignDocument, type PopupDesignDocument, type PopupNode } from '../../../../sdk/src/popupSchema';

/** The components, picture tools and backgrounds of PX-16 (ADR-061) in the editor, with the real Craft.js engine. */

const { checkWebsiteVideo } = vi.hoisted(() => ({ checkWebsiteVideo: vi.fn() }));
vi.mock('../../engage/websiteApi', () => ({ checkWebsiteVideo, listWebsiteAssets: vi.fn().mockResolvedValue([{ url: '/a.png', name: 'a.png', sizeBytes: 1, createdAt: '' }]), uploadWebsiteAsset: vi.fn() }));

const NEW = ['testimonial', 'carousel', 'icon', 'corner_badge', 'step_progress'];
const design = (children: PopupNode[], props: Record<string, unknown> = {}): PopupDesignDocument => ({ schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props, children } });
const picture = (id: string, props: object = {}): PopupNode => ({ id, type: 'image', props: { src: '/a.png', alt: id, ...props } });
const heading: PopupNode = { id: 'h', type: 'heading', props: { text: 'Hello', level: 2 } };
const item = (type: string) => LIBRARY_ITEMS.find((i) => i.type === type)!;

type Editing = Pick<ReturnType<typeof useEditor>, 'actions' | 'query'>;
async function open(document: PopupDesignDocument, { canvas = false, onAddStep }: { canvas?: boolean; onAddStep?: () => void } = {}) {
  let editing: Editing | undefined;
  const Capture = () => { editing = useEditor(); return null; };
  const frame = <Frame data={popupDocumentToCraftNodes(document)} />;
  render(
    <Editor resolver={CRAFT_RESOLVER}>
      {canvas ? <FormatCanvas format="centered_modal" viewport="desktop">{frame}</FormatCanvas> : frame}
      <Capture /><PropertiesPanel installationId="11111111-1111-1111-1111-111111111111" />
      <ComponentLibraryPanel targetContainerId="ROOT" onAddStep={onAddStep} />
    </Editor>);
  await waitFor(() => expect(editing!.query.getState().nodes.ROOT).toBeDefined());
  const saved = (): PopupDesignDocument => craftNodesToPopupDocument(editing!.query.getSerializedNodes() as unknown as CraftSerializedNodes);
  return {
    saved, editing: editing!,
    select: (id: string) => act(() => { editing!.actions.selectNode(id); }),
    add: (type: string, to = 'ROOT'): string | null => { let id: string | null = null; act(() => { id = insertComponent(editing!.query, editing!.actions, item(type), to); }); return id; },
    props: (id: string): Record<string, unknown> => { const find = (n: PopupNode): PopupNode | undefined => (n.id === id ? n : (n.children ?? []).map(find).find(Boolean)); return find(saved().root)!.props; },
  };
}
const type = (testId: string, value: string): void => { fireEvent.change(screen.getByTestId(testId), { target: { value } }); fireEvent.blur(screen.getByTestId(testId)); };
beforeEach(() => { checkWebsiteVideo.mockReset(); });

describe('one list of components in three places', () => {
  it('the library, the website script, the server and the settings know the same ones', () => {
    const all = LIBRARY_ITEMS.map((i) => i.type).sort();
    expect(all).toEqual([...LEAF_TYPES, ...CONTAINER_TYPES].sort());
    expect(LIBRARY_ITEMS.filter((i) => i.isCanvas).map((i) => i.type).sort()).toEqual([...CONTAINER_TYPES].sort());
    for (const t of NEW) { expect(PROPERTY_REGISTRY[t], t).toBeDefined(); expect(CRAFT_RESOLVER[t], t).toBeDefined(); }
  });
  it('the server and the website script know the same icons', () => { expect(Object.keys(POPUP_ICONS).sort()).toEqual([...POPUP_ICON_NAMES].sort()); });

  /** Every limit in the settings is one the server accepts, at both ends: a choice in the editor can always be saved. */
  it.each([...NEW, 'image', 'container'])('%s: whatever the settings allow, the server saves and the website shows', (t) => {
    const base: Record<string, unknown> = t === 'image' ? { src: '/a.png', alt: '' } : { ...item(t).defaultProps };
    for (const field of PROPERTY_REGISTRY[t]!) {
      const c = field.control;
      const values = c.kind === 'number' ? [c.min, c.max] : c.kind === 'select' || c.kind === 'segmented' ? c.options.map((o) => o.value).filter((v) => v !== '') : c.kind === 'text' || c.kind === 'multiline' ? ['x'.repeat(c.maxLength ?? 20)]
        : c.kind === 'color' ? ['#a1b2c3'] : c.kind === 'toggle' ? [true, false] : c.kind === 'stars' ? [0.5, 5] : c.kind === 'icon' ? Object.keys(POPUP_ICONS) : c.kind === 'video' || c.kind === 'image' ? ['https://shop.example/a.mp4'] : c.kind === 'focus' ? [0, 100] : [];
      expect(values.length, `${t}.${field.key}`).toBeGreaterThan(0);
      for (const value of values) {
        const node: PopupNode = { id: 'n', type: t, props: { ...base, [field.key]: value } };
        const d = field.rootOnly ? { ...design([]), root: { id: 'root', type: 'container', props: node.props } } : design([node]);
        const result = validatePopupDesign(d);
        expect(result.ok, `${t}.${field.key} = ${String(value)}: ${JSON.stringify(result)}`).toBe(true);
        expect(parsePopupDesignDocument(d)).not.toBeNull();
      }
    }
  });
  it.each(['javascript:alert(1)', 'data:video/mp4;base64,AA', 'ftp://shop.example/a.mp4'])('the server and the website script both refuse %s behind the pop-up', (address) => {
    for (const key of ['mediaPicture', 'mediaVideo']) {
      expect(validatePopupDesign(design([], { [key]: address })).ok).toBe(false);
      expect(parsePopupDesignDocument(design([], { [key]: address }))).toBeNull();
    }
  });
});

describe('a part that was only added', () => {
  it.each(NEW)('%s: can be saved, does not hide the pop-up, and comes back as it was', async (t) => {
    const { add, saved } = await open(design([heading]));
    expect(add(t)).not.toBeNull();
    const d = saved();
    expect(validatePopupDesign(d).ok).toBe(true);
    expect(parsePopupDesignDocument(d)).not.toBeNull();
    const shown = renderNode(d.root, { onAction: () => {} });
    expect(shown.textContent).toContain('Hello');
    expect(craftNodesToPopupDocument(popupDocumentToCraftNodes(d))).toEqual(d);
  });
  it('a rating starts with no stars and no words, and the settings say it must be real', async () => {
    const { add, props, select } = await open(design([heading]));
    const id = add('testimonial')!;
    expect(props(id)).toEqual({});
    select(id);
    expect(await screen.findByTestId('prop-testimonial-stars')).toHaveValue('');
    expect(screen.getByTestId('prop-testimonial-quote')).toHaveValue('');
    expect(screen.getByText(/Use only real ratings and real words of your customers/)).toBeInTheDocument();
    fireEvent.blur(screen.getByTestId('prop-testimonial-stars')); // only looking at it makes up nothing
    expect(props(id)).toEqual({});
  });
});

describe('the canvas', () => {
  it('shows what the website draws, and says what is missing', async () => {
    await open(design([
      { id: 't', type: 'testimonial', props: { stars: 4.5, quote: 'Fast delivery' } }, { id: 'e', type: 'testimonial', props: {} }, { id: 'c', type: 'carousel', props: {} },
      { id: 'i', type: 'icon', props: { icon: 'truck', text: 'Free' } }, { id: 'b', type: 'corner_badge', props: { text: 'New' } },
    ]), { canvas: true });
    expect(await screen.findByRole('img', { name: '4.5 out of 5 stars' })).toBeInTheDocument();
    for (const words of ['Fast delivery', 'Free', 'New', 'Add a real rating or a real quote', 'Click Image to add the first picture']) expect(screen.getByText(words)).toBeInTheDocument();
  });
  it('follows a change', async () => {
    const { select } = await open(design([{ id: 't', type: 'testimonial', props: { stars: 4 } }]), { canvas: true });
    select('t');
    await screen.findByTestId('prop-testimonial-quote');
    type('prop-testimonial-quote', 'So quick');
    await waitFor(() => expect(document.querySelector('blockquote')).toHaveTextContent('So quick'));
    type('prop-testimonial-quote', '');
    await waitFor(() => expect(document.querySelector('blockquote')).toBeNull());
  });
});

describe('adding', () => {
  // Where a click puts the rest, next to the carousel: popupEditorFriction.test.tsx.
  it('a carousel takes a picture and nothing else', async () => {
    const { add, saved } = await open(design([{ id: 'c', type: 'carousel', props: {}, children: [picture('p')] }]));
    add('image', 'c');
    expect(add('heading', 'c')).toBeNull();
    expect(saved().root.children!.map((n) => [n.type, n.children?.length ?? 0])).toEqual([['carousel', 2]]);
  });
  it('a step progress goes above the steps, also from inside one, and a first step leaves it there', async () => {
    const step = (id: string): PopupNode => ({ id, type: 'step', props: {}, children: [heading] });
    const { add, saved } = await open(design([step('s1')]));
    add('step_progress', 's1');
    expect(saved().root.children!.map((n) => n.type)).toEqual(['step_progress', 'step']);
    const made = withFirstStep(design([{ id: 'sp', type: 'step_progress', props: {} }, heading]))!;
    expect(made.document.root.children!.map((n) => n.type)).toEqual(['step_progress', 'step', 'step']);
  });
  it('a step progress is offered only where there can be steps', async () => {
    await open(design([heading]));
    expect(screen.queryByText('Step Progress')).toBeNull();
    document.body.replaceChildren();
    await open(design([heading]), { onAddStep: () => {} });
    expect(screen.getByText('Step Progress')).toBeInTheDocument();
  });
});

describe('the settings', () => {
  it('stars take a comma, refuse a number that is none, and can be emptied', async () => {
    const { select, props } = await open(design([{ id: 't', type: 'testimonial', props: {} }]));
    select('t');
    await screen.findByTestId('prop-testimonial-stars');
    type('prop-testimonial-stars', '4,8');
    await waitFor(() => expect(props('t')).toEqual({ stars: 4.8 }));
    type('prop-testimonial-stars', '9');
    expect(screen.getByText('A number from 0.5 to 5, or leave it empty.')).toBeInTheDocument();
    expect(props('t')).toEqual({ stars: 4.8 });
    type('prop-testimonial-stars', '');
    await waitFor(() => expect(props('t')).toEqual({}));
  });
  it('an icon is chosen by its picture', async () => {
    const { select, props } = await open(design([{ id: 'i', type: 'icon', props: { icon: 'check' } }]));
    select('i');
    fireEvent.click(await screen.findByRole('button', { name: 'truck' }));
    await waitFor(() => expect(props('i').icon).toBe('truck'));
    expect(screen.getByRole('button', { name: 'truck' })).toHaveAttribute('aria-pressed', 'true');
  });
  it('the point that stays in view is clicked, or moved with the arrow keys, and only for a chosen picture', async () => {
    const { select, props } = await open(design([picture('p'), picture('q', { src: '' })]));
    select('q');
    expect(await screen.findByTestId('prop-image-focusX-empty')).toHaveTextContent('Choose a picture first.');
    select('p');
    const box = await screen.findByTestId('prop-image-focusX');
    box.getBoundingClientRect = () => ({ left: 100, top: 100, width: 200, height: 100 }) as DOMRect;
    fireEvent.click(box, { detail: 1, clientX: 150, clientY: 175 });
    await waitFor(() => expect(props('p')).toMatchObject({ focusX: 25, focusY: 75 }));
    fireEvent.keyDown(screen.getByTestId('prop-image-focusX'), { key: 'ArrowRight' });
    await waitFor(() => expect(props('p')).toMatchObject({ focusX: 30, focusY: 75 }));
  });
  it('the shape goes back to the whole picture without leaving anything behind', async () => {
    const { select, props } = await open(design([picture('p')]));
    select('p');
    fireEvent.change(await screen.findByTestId('prop-image-shape'), { target: { value: 'square' } });
    await waitFor(() => expect(props('p').shape).toBe('square'));
    fireEvent.change(screen.getByTestId('prop-image-shape'), { target: { value: '' } });
    await waitFor(() => expect('shape' in props('p')).toBe(false));
  });
  it('a picture in a carousel has no height of its own', async () => {
    const { select } = await open(design([{ id: 'c', type: 'carousel', props: {}, children: [picture('p')] }]));
    select('p');
    await screen.findByTestId('prop-image-zoom');
    for (const key of ['height', 'shape', 'fill']) expect(screen.queryByTestId(`prop-image-${key}`), key).toBeNull();
  });
  it('a chosen picture stays chosen: the click does not go on to "Reset"', async () => {
    const { select, saved } = await open(design([heading]));
    select('ROOT');
    fireEvent.click(await screen.findByTestId('prop-container-mediaPicture'));
    const asset = await screen.findByTestId('prop-container-mediaPicture-asset-a.png');
    expect(fireEvent.click(asset)).toBe(false); // prevented, so the <label> around it does nothing more
    expect(saved().root.props).toEqual({ mediaPicture: '/a.png' });
  });
  it('a video is looked at first: a good one is used and its size is said, a bad one never gets into the design', async () => {
    const { select, saved } = await open(design([heading]));
    select('ROOT');
    await screen.findByTestId('prop-container-mediaVideo');
    checkWebsiteVideo.mockRejectedValueOnce(new Error('The file is larger than 5 MB.'));
    type('prop-container-mediaVideo', 'https://shop.example/big.mp4');
    expect(await screen.findByText('The file is larger than 5 MB.')).toBeInTheDocument();
    expect(saved().root.props).toEqual({});
    checkWebsiteVideo.mockResolvedValueOnce({ kind: 'video', sizeBytes: 1_572_864 });
    type('prop-container-mediaVideo', 'shop.example/a.mp4');
    expect(await screen.findByText('File checked: 1.5 MB')).toBeInTheDocument();
    expect(saved().root.props).toEqual({ mediaVideo: 'https://shop.example/a.mp4' });
    type('prop-container-mediaVideo', '');
    await waitFor(() => expect(saved().root.props).toEqual({}));
  });
});

describe('the design check', () => {
  const button: PopupNode = { id: 'b', type: 'button', props: { label: 'Shop', action: { type: 'open_url', url: 'https://shop.example' } } };
  const close: PopupNode = { id: 'x', type: 'close_button', props: {} };
  const ids = (children: PopupNode[], props: object = {}, format: 'centered_modal' | 'multi_step' | 'top_announcement_bar' = 'centered_modal') => checkDesign({ ...design([...children, button, close], props as Record<string, unknown>) }, format).map((a) => `${a.id}:${a.nodeId}`);
  it('finds the parts that visitors do not see yet', () => {
    expect(ids([{ id: 't', type: 'testimonial', props: { author: 'A' } }])).toEqual(['empty:t']);
    expect(ids([{ id: 'c', type: 'carousel', props: {} }])).toEqual(['no_picture:c']);
    expect(ids([{ id: 'g', type: 'corner_badge', props: { text: ' ' } }])).toEqual(['empty:g']);
    expect(ids([{ id: 's', type: 'step_progress', props: {} }])).toEqual(['no_steps:s']);
  });
  it('says nothing about parts that are fine', () => {
    expect(ids([{ id: 't', type: 'testimonial', props: { stars: 5 } }, { id: 'c', type: 'carousel', props: {}, children: [picture('p')] }, { id: 'g', type: 'corner_badge', props: { text: 'New' } }, { id: 'i', type: 'icon', props: { icon: 'check' } }])).toEqual([]);
    const step = (id: string): PopupNode => ({ id, type: 'step', props: {}, children: [{ ...button, id: `${id}b`, props: { label: 'Next', action: { type: id === 's1' ? 'next_step' : 'close' } } }] });
    expect(checkDesign(design([{ id: 'sp', type: 'step_progress', props: {} }, step('s1'), step('s2')]), 'multi_step').map((a) => a.id)).not.toContain('outside_steps');
  });
  it('finds a badge that can hardly be read', () => {
    expect(ids([{ id: 'g', type: 'corner_badge', props: { text: 'New', background: '#ffffff', color: '#eeeeee' } }])).toEqual(['contrast:g']);
  });
  it('asks for a still picture under a video, and for enough color over it', () => {
    expect(ids([heading], { mediaVideo: 'https://shop.example/a.mp4' })).toEqual(['no_still:root']);
    expect(ids([heading], { mediaPicture: '/a.png', mediaVeil: 10 })).toEqual(['over_picture:root']);
    expect(ids([heading], { mediaPicture: '/a.png', mediaVideo: 'https://shop.example/a.mp4' })).toEqual([]);
    expect(ids([heading], { mediaPicture: '/a.png', mediaVeil: 10 }, 'top_announcement_bar')).toEqual([]); // a bar has none
  });
});
