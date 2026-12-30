import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Editor, Frame, useEditor } from '@craftjs/core';
import { validatePopupDesign } from '../../../../server/src/engage/website/popupSchema';
import type { PopupNode } from '../../../../sdk/src/popupSchema.js';
import { ActionPropertyField, type ButtonAction } from '../../engage/popupEditor/actionEditor';
import { LIBRARY_ITEMS } from '../../engage/popupEditor/componentLibrary';
import { CRAFT_RESOLVER } from '../../engage/popupEditor/craftComponents';
import { popupDocumentToCraftNodes } from '../../engage/popupEditor/craftSchema';
import { PropertiesPanel } from '../../engage/popupEditor/PropertiesPanel';
import { fullAddress, ImagePropertyField, SegmentedPropertyField, TextPropertyField, UrlPropertyField } from '../../engage/popupEditor/propertyControls';
import { PROPERTY_REGISTRY } from '../../engage/popupEditor/propertyRegistry';

/** PX-19, B1 to B4: nothing a person does in the panel may produce a design the server refuses, because then nothing at
 * all is saved any more; and nothing they typed may vanish without a word. */

const accepted = (node: PopupNode): boolean =>
  validatePopupDesign({ schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: [node] } }).ok;
const type = (testId: string, words: string): void => {
  fireEvent.change(screen.getByTestId(testId), { target: { value: words } });
  fireEvent.blur(screen.getByTestId(testId));
};

describe('a button that opens a link (B1)', () => {
  function Action({ start, seen }: { start: ButtonAction; seen: ButtonAction[] }): JSX.Element {
    const [value, setValue] = useState(start);
    return <ActionPropertyField label="When clicked" value={value} testId="a" onCommit={(next) => { seen.push(next); setValue(next); }} />;
  }
  const pressed = () => screen.getAllByRole('button', { pressed: true }).map((b) => b.textContent);

  it('changes nothing in the design until there is an address, and says so', () => {
    const seen: ButtonAction[] = [];
    render(<Action start={{ type: 'submit_form' }} seen={seen} />);
    fireEvent.click(screen.getByTestId('a-open_url'));
    expect(seen).toEqual([]);
    expect(pressed()).toEqual(['Open a link']);
    expect(screen.getByTestId('a-needs-address')).toHaveTextContent('Until then it stays “Submit form”.');
    expect(screen.queryByTestId('a-submit-form-notice')).toBeNull();
    type('a-url', 'www.shop.com/indirim');
    expect(seen).toEqual([{ type: 'open_url', url: 'https://www.shop.com/indirim' }]);
    expect(screen.queryByTestId('a-needs-address')).toBeNull();
    fireEvent.click(screen.getByTestId('a-new-tab'));
    expect(seen.at(-1)).toEqual({ type: 'open_url', url: 'https://www.shop.com/indirim', newTab: true });
  });

  it('can be left again, back to what it was or to something else', () => {
    const seen: ButtonAction[] = [];
    render(<Action start={{ type: 'close' }} seen={seen} />);
    fireEvent.click(screen.getByTestId('a-open_url'));
    fireEvent.click(screen.getByTestId('a-close'));
    expect(pressed()).toEqual(['Close pop-up']);
    expect(screen.queryByTestId('a-url')).toBeNull();
    fireEvent.click(screen.getByTestId('a-open_url'));
    fireEvent.click(screen.getByTestId('a-next_step'));
    expect(pressed()).toEqual(['Next step']);
    expect(seen).toEqual([{ type: 'next_step' }]);
  });

  it('keeps its address when "Open a link" is clicked again, and starts empty after another choice', () => {
    const seen: ButtonAction[] = [];
    render(<Action start={{ type: 'open_url', url: 'https://a.com/', newTab: true }} seen={seen} />);
    fireEvent.click(screen.getByTestId('a-open_url'));
    expect(seen).toEqual([]);
    expect(screen.getByTestId('a-url')).toHaveValue('https://a.com/');
    fireEvent.click(screen.getByTestId('a-close'));
    expect(screen.queryByTestId('a-url')).toBeNull();
  });

  it('follows an undo back to what it did before', () => {
    const show = (value: ButtonAction) => <ActionPropertyField label="When clicked" value={value} testId="a" onCommit={vi.fn()} />;
    const { rerender } = render(show({ type: 'close' }));
    fireEvent.click(screen.getByTestId('a-open_url'));
    rerender(show({ type: 'open_url', url: 'https://a.com' }));
    rerender(show({ type: 'close' }));
    expect(pressed()).toEqual(['Close pop-up']);
  });

  it('can be finished in a design that was left without an address', () => {
    const seen: ButtonAction[] = [];
    render(<Action start={{ type: 'open_url', url: '' }} seen={seen} />);
    expect(screen.getByTestId('a-needs-address')).toHaveTextContent(/^Write the address to finish\.$/);
    type('a-url', 'https://a.com');
    expect(seen).toEqual([{ type: 'open_url', url: 'https://a.com' }]);
  });
});

describe('a web address (B2)', () => {
  it.each([
    ['www.shop.com/indirim', 'https://www.shop.com/indirim'], ['  shop.com.tr ', 'https://shop.com.tr'], ['shop.com:8080/a?b=1#c', 'https://shop.com:8080/a?b=1#c'],
    ['çiçek.com/güller', 'https://çiçek.com/güller'], ['//shop.com/a', 'https://shop.com/a'], ['http://shop.com', 'http://shop.com'], ['HTTPS://shop.com', 'HTTPS://shop.com'],
  ])('%s is stored as %s, which the server accepts', (typed, stored) => {
    expect(fullAddress(typed)).toBe(stored);
    expect(accepted({ id: 'b', type: 'button', props: { label: 'Go', action: { type: 'open_url', url: stored } } })).toBe(true);
  });
  it.each(['', '  ', '/indirim', 'shop', 'https://', 'a@shop.com', 'mailto:a@shop.com', 'javascript:alert(1)', 'data:text/html,x', 'our sale.now on', '10.5', `www.shop.com/${'a'.repeat(2000)}`])('%s is no address', (typed) => {
    expect(fullAddress(typed)).toBeNull();
  });

  it('stays in the field with the reason when it cannot be used', () => {
    const seen = vi.fn();
    const { rerender } = render(<UrlPropertyField label="URL" value="" onCommit={seen} testId="u" />);
    type('u', 'our shop');
    expect(screen.getByTestId('u')).toHaveValue('our shop');
    expect(screen.getByRole('alert')).toHaveTextContent('Write a full web address, like https://www.example.com/sale.');
    expect(seen).not.toHaveBeenCalled();
    rerender(<UrlPropertyField label="URL" value="https://a.com" onCommit={seen} testId="u" />);
    type('u', '');
    expect(screen.getByRole('alert')).toHaveTextContent('The last one stays until then.');
    expect(seen).not.toHaveBeenCalled();
  });
});

describe('a text the server needs (B3)', () => {
  const fields = Object.entries(PROPERTY_REGISTRY).flatMap(([kind, defs]) => defs
    .filter((d) => d.control.kind === 'text' || d.control.kind === 'multiline')
    .map((d) => ({ kind, key: d.key, required: 'required' in d.control && d.control.required === true })));

  it.each(fields)('$kind.$key: is marked exactly when an empty one would stop all saving', ({ kind, key, required }) => {
    const props = { ...LIBRARY_ITEMS.find((i) => i.type === kind)!.defaultProps };
    if (kind === 'countdown') props.endsAt = '2099-01-01T00:00:00.000Z';
    expect(accepted({ id: 'n', type: kind, props })).toBe(true);
    expect(accepted({ id: 'n', type: kind, props: { ...props, [key]: '' } })).toBe(!required);
  });

  const PERMISSION = { id: 'p', type: 'email_permission', props: { label: 'Yes, email me' } };
  const NAME = (id: string): PopupNode => ({ id, type: 'input_field', props: { name: 'field', label: 'Label' } });
  let editing: ReturnType<typeof useEditor>;
  const Capture = () => { editing = useEditor(); return null; };
  const open = async (children: PopupNode[]) => {
    render(<Editor resolver={CRAFT_RESOLVER}><Frame data={popupDocumentToCraftNodes({ schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children } })} /><PropertiesPanel installationId="i" /><Capture /></Editor>);
    await screen.findByTestId('properties-panel-empty');
  };
  const select = (id: string) => act(() => { editing.actions.selectNode(id); });
  const prop = (id: string, key: string) => (editing.query.node(id).get().data.props as Record<string, unknown>)[key];

  it.each([[PERMISSION, 'p', 'label', 'Yes, email me'], [NAME('a'), 'a', 'name', 'field']] as const)('an emptied one keeps the last text and says why', async (node, id, key, last) => {
    await open([node]);
    select(id);
    const at = `prop-${node.type}-${key}`;
    type(at, '');
    expect(prop(id, key)).toBe(last);
    type(at, '  ');
    expect(screen.getByRole('alert')).toHaveTextContent('This cannot be empty. The last text stays until you write a new one.');
    expect(prop(id, key)).toBe(last);
    type(at, 'new_one');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(prop(id, key)).toBe('new_one');
  });

  it('what is half typed for one component does not turn up in the next one', async () => {
    await open([NAME('a'), NAME('b')]);
    select('a');
    type('prop-input_field-name', 'Not A Name');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    select('b');
    expect(screen.getByTestId('prop-input_field-name')).toHaveValue('field');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('the name of a setting', () => {
  it('presses neither its first choice nor its reset arrow, and still leads to a field', () => {
    const chosen = vi.fn(); const reset = vi.fn();
    const options = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }];
    render(<>
      <SegmentedPropertyField label="Kind" value="b" options={options} onCommit={chosen} testId="s" />
      <TextPropertyField label="Words" value="x" onCommit={chosen} onReset={reset} testId="t" />
      <ImagePropertyField label="Picture" value="" installationId="i" onCommit={chosen} testId="i" />
    </>);
    for (const name of ['Kind', 'Words', 'Picture']) fireEvent.click(screen.getByText(name));
    expect(chosen).not.toHaveBeenCalled();
    expect(reset).not.toHaveBeenCalled();
    expect(screen.queryByTestId('i-picker')).toBeNull();
    fireEvent.click(screen.getByTestId('s-a'));
    expect(chosen).toHaveBeenCalledExactlyOnceWith('a');
    fireEvent.click(screen.getByLabelText('Reset Words to default'));
    expect(reset).toHaveBeenCalledOnce();
  });
});
