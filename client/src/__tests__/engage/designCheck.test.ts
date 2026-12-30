import { readFileSync } from 'fs';
import { listPopupTemplates } from '../../../../server/src/engage/website/popupTemplates';
import type { PopupDesignDocument, PopupNode } from '../../../../sdk/src/popupSchema';
import { checkDesign, contrast } from '@/engage/popupEditor/designCheck';
import type { PopupFormat } from '@/engage/websiteApi';

const close: PopupNode = { id: 'x', type: 'close_button', props: {} };
const button = (props: object = {}): PopupNode => ({ id: 'b', type: 'button', props: { label: 'Shop now', action: { type: 'open_url', url: 'https://shop.example' }, ...props } });
const heading = (props: object = {}): PopupNode => ({ id: 'h', type: 'heading', props: { text: 'Hello', level: 2, ...props } });
const design = (children: PopupNode[], props: object = {}): PopupDesignDocument => ({ schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: { ...props }, children } });
const ids = (children: PopupNode[], props: object = {}, format: PopupFormat = 'centered_modal') => checkDesign(design(children, props), format).map((a) => `${a.id}:${a.nodeId}`);

describe('the design check', () => {
  it('measures contrast as WCAG does', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 1);
    expect(contrast('#123456', '#123456')).toBe(1);
  });

  it('has nothing to say about our own templates and what AI made: a false alarm teaches people to skip the real ones', () => {
    const templates = (['tr', 'en'] as const).flatMap((language) => listPopupTemplates({ language }));
    expect(templates.length).toBeGreaterThan(40);
    const made = JSON.parse(readFileSync('../e2e-engage/ai-versions.json', 'utf8')) as Array<{ document: PopupDesignDocument; format: PopupFormat }>;
    const found = [...templates.map((t) => checkDesign(t.document as PopupDesignDocument, t.format as PopupFormat)), ...made.map((v) => checkDesign(v.document, v.format))].flat();
    expect(found).toEqual([]);
  });

  it('finds words that can hardly be read, on the ground they really stand on', () => {
    const pale = heading({ color: '#dddddd' });
    expect(ids([pale, button(), close])).toEqual(['contrast:h']);
    expect(ids([pale, button(), close], { background: '#111111' })).toEqual([]);
    // Nearest box, the colour it hands down, and both ends of a gradient.
    const box = (props: object): PopupNode => ({ id: 'box', type: 'container', props, children: [heading()] });
    expect(ids([box({ background: '#111111' }), button(), close])).toEqual(['contrast:h']);
    expect(ids([box({ background: '#111111', color: '#ffffff' }), button(), close])).toEqual([]);
    expect(ids([box({ background: '#111111', backgroundEnd: '#f5f5f5', color: '#ffffff' }), button(), close])).toEqual(['contrast:h']);
  });

  it('allows large letters less contrast than small ones', () => {
    expect(ids([heading({ color: '#8a8a8a', fontSize: 40 }), button(), close])).toEqual([]);
    expect(ids([{ id: 't', type: 'text', props: { text: 'Hello', color: '#8a8a8a' } }, button(), close])).toEqual(['contrast:t']);
  });

  it('finds a button that cannot be read or found', () => {
    expect(ids([heading(), button({ background: '#ffee00', color: '#ffffff' }), close])).toContain('contrast:b');
    expect(ids([heading(), button({ background: '#fdfdfd', color: '#111111' }), close])).toEqual(['pale_button:b']);
    expect(ids([heading(), button({ style: 'link' }), close])).toEqual(['no_button:b']);
    expect(ids([heading(), close])).toEqual(['no_button:root']);
    expect(ids([heading(), { id: 'c', type: 'coupon_code', props: { code: 'YENI10' } }, close])).toEqual([]);
    expect(ids([heading(), { id: 'f', type: 'form', props: {}, children: [] }, close])).toEqual(['no_button:root']);
  });

  it('knows the colors a button has by itself, also in a dark pop-up and in a bar', () => {
    expect(ids([heading(), button(), button({ style: 'secondary' }), close], { background: '#101010' })).toEqual([]);
    expect(ids([heading(), button(), close], {}, 'top_announcement_bar')).toEqual([]);
  });

  it('finds words that are too long, and nothing in the small print', () => {
    const long = (n: number) => 'word '.repeat(n / 5).trim() + '.';
    expect(ids([heading({ text: long(70) }), { id: 't', type: 'text', props: { text: long(300) } }, button({ label: long(40) }), close])).toEqual(['long_heading:h', 'long_text:t', 'long_button:b']);
    expect(ids([heading(), { id: 't', type: 'text', props: { text: long(300), variant: 'small' } }, button(), close])).toEqual([]);
  });

  it('finds a window without a way out, also in one step of several', () => {
    expect(ids([heading(), button()])).toEqual(['no_close:root']);
    expect(ids([heading(), button({ action: { type: 'close' } })])).toEqual([]);
    expect(ids([heading(), button()], {}, 'embedded_form')).toEqual([]);
    const step = (id: string, children: PopupNode[]): PopupNode => ({ id, type: 'step', props: {}, children });
    expect(ids([step('s1', [button(), close]), step('s2', [heading()])], {}, 'multi_step')).toEqual(['no_close:s2']);
  });

  it('finds an empty design, empty words and a countdown that is over', () => {
    expect(ids([])).toEqual(['empty:root']);
    const over: PopupNode = { id: 'c', type: 'countdown', props: { endsAt: '2020-01-01T00:00:00Z', expiredBehavior: 'hide' } };
    expect(ids([heading({ text: ' ' }), button({ label: '' }), over, close])).toEqual(['empty:h', 'empty:b', 'countdown_over:c']);
  });

  const field = (id: string, type = 'input_field', name = id): PopupNode => ({ id, type, props: { name, label: id } });
  const form = (id: string, children: PopupNode[]): PopupNode => ({ id, type: 'form', props: { submitAction: { type: 'submit_form' } }, children });
  const press = (id: string, type: string): PopupNode => ({ id, type: 'button', props: { label: 'OK', action: { type } } });
  const step = (id: string, children: PopupNode[]): PopupNode => ({ id, type: 'step', props: {}, children: [...children, { ...close, id: `x-${id}` }] });

  it('finds answers that no button sends (PX-19)', () => {
    expect(ids([form('f', [field('email', 'email_field'), press('b', 'close')]), close])).toEqual(['not_sent:b']);
    expect(ids([form('f', [field('email', 'email_field'), press('b', 'submit_form')]), close])).toEqual([]);
    // A form of its own is not sent by the button of another one; a button in no form sends everything.
    expect(ids([form('f', [field('a'), press('b', 'submit_form')]), form('g', [field('c')]), close])).toEqual(['not_sent:b']);
    expect(ids([form('f', [field('a')]), press('b', 'submit_form'), close])).toEqual([]);
    expect(ids([field('a'), press('b', 'open_url'), close])).toEqual(['not_sent:b']);
    // The last step sends what was typed in the ones before it.
    expect(ids([step('s1', [field('a'), press('b1', 'next_step')]), step('s2', [field('c'), press('b2', 'submit_form')])], {}, 'multi_step')).toEqual([]);
    expect(ids([step('s1', [form('f', [field('a'), press('b1', 'next_step')])]), step('s2', [form('g', [field('c'), press('b2', 'submit_form')])])], {}, 'multi_step')).toEqual([]);
    expect(ids([step('s1', [field('a'), press('b1', 'next_step')]), step('s2', [press('b2', 'close')])], {}, 'multi_step')).toEqual(['not_sent:b1']);
  });

  it('finds a step that sends the answers before the last one, unless it also offers a way on (PX-19)', () => {
    const last = step('s2', [button()]);
    expect(ids([step('s1', [field('a'), press('b1', 'submit_form')]), last], {}, 'multi_step')).toEqual(['sent_early:b1']);
    expect(ids([step('s1', [field('a'), press('b1', 'submit_form'), press('b3', 'next_step')]), last], {}, 'multi_step')).toEqual([]);
    expect(ids([step('s1', [button({ action: { type: 'next_step' } })]), step('s2', [field('a'), press('b1', 'submit_form')])], {}, 'multi_step')).toEqual([]);
  });

  it('finds two fields that are saved under one name, a missing picture, and what is in no step (PX-19)', () => {
    expect(ids([form('f', [field('a', 'input_field', 'field'), field('c', 'input_field', 'field'), press('b', 'submit_form')]), close])).toEqual(['same_name:c']);
    const image = (src: string): PopupNode => ({ id: 'i', type: 'image', props: { src, alt: '' } });
    expect(ids([image(''), button(), close])).toEqual(['no_picture:i']);
    expect(ids([image('/a.png'), button(), close])).toEqual([]);
    expect(ids([heading(), step('s1', [button()])], {}, 'multi_step')).toEqual(['outside_steps:h']);
    expect(ids([heading(), button(), close], {}, 'multi_step')).toEqual([]); // no step at all: all of it is shown
  });
});
