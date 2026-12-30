import { act, render, waitFor } from '@testing-library/react';
import { Editor, Frame, useEditor } from '@craftjs/core';
import { CRAFT_RESOLVER } from '../../engage/popupEditor/craftComponents';
import { popupDocumentToCraftNodes } from '../../engage/popupEditor/craftSchema';
import { insertComponent } from '../../engage/popupEditor/ComponentLibraryPanel';
import { LIBRARY_ITEMS } from '../../engage/popupEditor/componentLibrary';
import { duplicateNode } from '../../engage/popupEditor/structuralActions';
import { freeFieldName } from '../../engage/popupEditor/insertDefaults';
import { withFirstStep } from '../../engage/popupEditor/addStep';
import { validatePopupDesign } from '../../../../server/src/engage/website/popupSchema';
import type { PopupNode } from '../../../../sdk/src/popupSchema';

/** PX-19: what a component starts with when a shop builds a form by hand, in the real Craft.js engine. */

type Editing = Pick<ReturnType<typeof useEditor>, 'actions' | 'query'>;
async function open(children: PopupNode[] = []) {
  let editing: Editing | undefined;
  const Capture = () => { editing = useEditor(); return null; };
  render(<Editor resolver={CRAFT_RESOLVER}><Frame data={popupDocumentToCraftNodes({ schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children } })} /><Capture /></Editor>);
  await waitFor(() => expect(editing!.query.getState().nodes.ROOT).toBeDefined());
  const add = (type: string, to = 'ROOT'): string => {
    let id: string | null = null;
    act(() => { id = insertComponent(editing!.query, editing!.actions, LIBRARY_ITEMS.find((i) => i.type === type)!, to); });
    return id!;
  };
  const props = (id: string) => editing!.query.node(id).get().data.props as Record<string, unknown>;
  return { add, props, copy: (id: string) => { let made: string | null = null; act(() => { made = duplicateNode(editing!.actions, editing!.query, id); }); return made!; }, query: editing!.query };
}

describe('a new button', () => {
  it('sends the answers when the pop-up asks for some, and the second one closes it', async () => {
    const { add, props } = await open();
    const form = add('form');
    add('email_field', form);
    expect(props(add('button', form)).action).toEqual({ type: 'submit_form' });
    expect(props(add('button', form)).action).toEqual({ type: 'close' });
  });
  it('also sends them when the field or the button is not in the form', async () => {
    const { add, props } = await open();
    add('phone_field');
    expect(props(add('button')).action).toEqual({ type: 'submit_form' });
  });
  it('closes a pop-up that asks nothing', async () => {
    const { add, props } = await open();
    add('heading');
    expect(props(add('button')).action).toEqual({ type: 'close' });
  });
});

describe('the name an answer is saved under', () => {
  it('is different for every field, also for a copy and inside a copied form', async () => {
    const { add, props, copy, query } = await open();
    const form = add('form');
    const [a, b] = [add('input_field', form), add('input_field', form)];
    expect([props(a).name, props(b).name, props(copy(b)).name]).toEqual(['field', 'field_2', 'field_3']);
    const second = copy(form);
    expect(query.node(second).get().data.nodes.map((id) => props(id).name)).toEqual(['field_4', 'field_5', 'field_6']);
  });
  it('stays one the server accepts, however long it is', () => {
    const long = 'a'.repeat(64);
    expect(freeFieldName(long, new Set([long]))).toBe(`${'a'.repeat(62)}_2`);
    expect(freeFieldName('field_2', new Set(['field', 'field_2']))).toBe('field_3');
    expect(freeFieldName('email', new Set(['field']))).toBe('email');
  });
});

describe('the first step', () => {
  const doc = (children: PopupNode[]) => ({ schemaVersion: 'popup-v1' as const, root: { id: 'root', type: 'container', props: { background: '#ffffff' }, children } });
  const deep = (levels: number): PopupNode => ({ id: `c${levels}`, type: 'container', props: {}, ...(levels > 1 ? { children: [deep(levels - 1)] } : {}) });
  it('takes along what is there, keeps the look, and stays within what the server accepts', () => {
    const made = withFirstStep(doc([deep(8)]))!;
    expect(made.document.root.props).toEqual({ background: '#ffffff' });
    expect(validatePopupDesign(made.document).ok).toBe(true);
    expect(withFirstStep(doc([deep(9)]))).toBeNull();
  });
  it('leaves a pop-up with steps alone', () => {
    expect(withFirstStep(doc([{ id: 's', type: 'step', props: {} }, deep(1)]))).toBeNull();
    expect(withFirstStep(doc([]))).toBeNull();
  });
});
