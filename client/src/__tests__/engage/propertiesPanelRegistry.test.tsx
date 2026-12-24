import { useEffect } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Editor, Frame, useEditor, type SerializedNodes } from '@craftjs/core';
import { CRAFT_RESOLVER } from '../../engage/popupEditor/craftComponents.js';
import { popupDocumentToCraftNodes } from '../../engage/popupEditor/craftSchema.js';
import { PropertiesPanel } from '../../engage/popupEditor/PropertiesPanel.js';
import type { PopupDesignDocument, PopupNode } from '../../../../sdk/src/popupSchema.js';
import type { WebsiteAsset } from '../../engage/websiteApi.js';

// Phase 8D.6C: the image type's `src` field now renders `ImagePropertyField` (a picker backed by
// websiteApi.ts), not a plain URL text field — mocked here so this file stays a pure Craft.js-engine test
// with no real network/installation dependency, matching every other type's coverage in this file.
const { listWebsiteAssets, uploadWebsiteAsset } = vi.hoisted(() => ({ listWebsiteAssets: vi.fn(), uploadWebsiteAsset: vi.fn() }));
vi.mock('../../engage/websiteApi.js', () => ({ listWebsiteAssets, uploadWebsiteAsset }));

/**
 * Phase 8D.3F: real-Craft.js-engine coverage for the property registry's remaining 12 component types
 * (popupEditorCraftIntegration.test.tsx already proves every type mounts on the canvas; this file proves
 * each one's inspector actually renders the right controls and edits the right props), plus the
 * required-vs-optional Reset-button correctness fix (propertyRegistry.ts's `optional` flag).
 */

function SelectOnMount({ id }: { id: string }): null {
  const { actions } = useEditor();
  useEffect(() => { actions.selectNode(id); }, [actions, id]);
  return null;
}

function mountSelected(root: PopupNode, selectId: string) {
  const doc: PopupDesignDocument = { schemaVersion: 'popup-v1', root };
  const nodes: SerializedNodes = popupDocumentToCraftNodes(doc);
  return render(
    <Editor resolver={CRAFT_RESOLVER}>
      <Frame data={nodes} />
      <PropertiesPanel installationId="11111111-1111-1111-1111-111111111111" />
      <SelectOnMount id={selectId} />
    </Editor>,
  );
}

describe('PropertiesPanel: remaining component inspectors (8D.3F)', () => {
  it('input_field: shows name/label/placeholder/required, and editing commits through setProp', async () => {
    mountSelected({ id: 'root', type: 'container', props: {}, children: [{ id: 'f1', type: 'input_field', props: { name: 'full_name', label: 'Name' } }] }, 'f1');
    await waitFor(() => expect(screen.getByTestId('prop-input_field-name')).toBeInTheDocument());
    expect(screen.getByTestId('prop-input_field-label')).toBeInTheDocument();
    expect(screen.getByTestId('prop-input_field-placeholder')).toBeInTheDocument();
    expect(screen.getByTestId('prop-input_field-required')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('prop-input_field-label'), { target: { value: 'Full name' } });
    fireEvent.blur(screen.getByTestId('prop-input_field-label'));
    await waitFor(() => expect(screen.getByTestId('prop-input_field-label')).toHaveValue('Full name'));
  });

  it('checkbox: has no placeholder control (the SDK renderer never reads one for this type)', async () => {
    mountSelected({ id: 'root', type: 'container', props: {}, children: [{ id: 'c1', type: 'checkbox', props: { name: 'opt', label: 'Opt in' } }] }, 'c1');
    await waitFor(() => expect(screen.getByTestId('prop-checkbox-name')).toBeInTheDocument());
    expect(screen.queryByTestId('prop-checkbox-placeholder')).toBeNull();
  });

  it('a required field (e.g. input_field.name) offers no Reset button; an optional one (placeholder) does once set', async () => {
    mountSelected({ id: 'root', type: 'container', props: {}, children: [{ id: 'f1', type: 'input_field', props: { name: 'full_name', label: 'Name', placeholder: 'Jane Doe' } }] }, 'f1');
    await waitFor(() => expect(screen.getByTestId('prop-input_field-name')).toBeInTheDocument());
    expect(screen.queryByLabelText('Reset Field name to default')).toBeNull();
    expect(screen.getByLabelText('Reset Placeholder to default')).toBeInTheDocument();
  });

  it('divider: has no editable properties (dividerProps is an empty schema), and is not stuck on the old "arrives later" message', async () => {
    mountSelected({ id: 'root', type: 'container', props: {}, children: [{ id: 'd1', type: 'divider', props: {} }] }, 'd1');
    await waitFor(() => expect(screen.getByTestId('properties-fields-empty')).toBeInTheDocument());
    expect(screen.queryByText(/arrive in a later update/)).toBeNull();
  });

  it('countdown: expiredMessage only appears once expiredBehavior is show_message (progressive disclosure)', async () => {
    mountSelected({ id: 'root', type: 'container', props: {}, children: [{ id: 'cd1', type: 'countdown', props: { endsAt: '2099-01-01T00:00:00.000Z', expiredBehavior: 'hide' } }] }, 'cd1');
    await waitFor(() => expect(screen.getByTestId('prop-countdown-endsAt')).toBeInTheDocument());
    expect(screen.queryByTestId('prop-countdown-expiredMessage')).toBeNull();
    fireEvent.change(screen.getByTestId('prop-countdown-expiredBehavior'), { target: { value: 'show_message' } });
    await waitFor(() => expect(screen.getByTestId('prop-countdown-expiredMessage')).toBeInTheDocument());
  });

  it('coupon_code: rejects a code with disallowed characters instead of committing it', async () => {
    mountSelected({ id: 'root', type: 'container', props: {}, children: [{ id: 'co1', type: 'coupon_code', props: { code: 'SAVE10' } }] }, 'co1');
    await waitFor(() => expect(screen.getByTestId('prop-coupon_code-code')).toBeInTheDocument());
    const input = screen.getByTestId('prop-coupon_code-code');
    fireEvent.change(input, { target: { value: 'has a space!' } });
    fireEvent.blur(input);
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
    expect(input).toHaveValue('has a space!'); // shown with its error, never committed
  });

  it('consent_checkbox: category is a select over the four CONSENT_CATEGORIES', async () => {
    mountSelected({ id: 'root', type: 'container', props: {}, children: [{ id: 'cc1', type: 'consent_checkbox', props: { category: 'website_marketing', label: 'I agree' } }] }, 'cc1');
    await waitFor(() => expect(screen.getByTestId('prop-consent_checkbox-category')).toBeInTheDocument());
    const select = screen.getByTestId('prop-consent_checkbox-category') as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.value).sort()).toEqual(['analytics', 'essential', 'personalization', 'website_marketing']);
  });

  it('columns: count is a numeric select limited to 2 or 3', async () => {
    mountSelected({ id: 'root', type: 'container', props: {}, children: [{ id: 'col1', type: 'columns', props: { count: 2 } }] }, 'col1');
    await waitFor(() => expect(screen.getByTestId('prop-columns-count')).toBeInTheDocument());
    const select = screen.getByTestId('prop-columns-count') as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.value).sort()).toEqual(['2', '3']);
  });

  it('form: submitAction uses the same generic action editor as button.action, keyed to submitAction not action', async () => {
    mountSelected({ id: 'root', type: 'container', props: {}, children: [{ id: 'form1', type: 'form', props: { submitAction: { type: 'submit_form' } } }] }, 'form1');
    await waitFor(() => expect(screen.getByTestId('prop-form-submitAction')).toBeInTheDocument());
    expect(screen.getByTestId('prop-form-successMessage')).toBeInTheDocument();
  });

  it('step: title is optional and offers Reset once set', async () => {
    mountSelected({ id: 'root', type: 'container', props: {}, children: [{ id: 's1', type: 'step', props: { title: 'Step one' } }] }, 's1');
    await waitFor(() => expect(screen.getByTestId('prop-step-title')).toBeInTheDocument());
    expect(screen.getByLabelText('Reset Step title to default')).toBeInTheDocument();
  });

  it('close_button: ariaLabel is optional text with a placeholder fallback', async () => {
    mountSelected({ id: 'root', type: 'container', props: {}, children: [{ id: 'cl1', type: 'close_button', props: {} }] }, 'cl1');
    await waitFor(() => expect(screen.getByTestId('prop-close_button-ariaLabel')).toBeInTheDocument());
    expect(screen.queryByLabelText('Reset Accessible label to default')).toBeNull(); // absent, nothing to reset yet
  });

  it('image: src renders the asset-picker control, scoped to this editor\'s own installation, and choosing an asset commits via setProp (8D.6C)', async () => {
    const asset: WebsiteAsset = { url: 'https://cdn.example.com/picked.png', name: 'picked.png', sizeBytes: 1, createdAt: '2026-01-01T00:00:00.000Z' };
    listWebsiteAssets.mockResolvedValue([asset]);
    mountSelected({ id: 'root', type: 'container', props: {}, children: [{ id: 'img1', type: 'image', props: { src: '' } }] }, 'img1');
    await waitFor(() => expect(screen.getByTestId('prop-image-src')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('prop-image-src'));
    await waitFor(() => expect(listWebsiteAssets).toHaveBeenCalledWith('11111111-1111-1111-1111-111111111111'));
    await waitFor(() => expect(screen.getByTestId('prop-image-src-asset-picked.png')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('prop-image-src-asset-picked.png'));
    await waitFor(() => expect(screen.getByText('https://cdn.example.com/picked.png')).toBeInTheDocument());
  });
});
