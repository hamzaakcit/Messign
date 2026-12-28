import { describe, expect, it } from 'vitest';
import { popupLook, popupNodeStyle } from './popupLook.js';

describe('popupNodeStyle', () => {
  it('leaves a design from before these settings as it was', () => {
    expect(popupNodeStyle('heading', { text: 'A', level: 2 })).toEqual({});
    expect(popupNodeStyle('text', { text: 'A', align: 'center' })).toEqual({ textAlign: 'center' });
    expect(popupNodeStyle('container', { background: '#112233', padding: 8 })).toEqual({ backgroundColor: '#112233', padding: '8px' });
    expect(popupNodeStyle('columns', { count: 3 })).toEqual({ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' });
  });
  it('draws sizes, gradients and layouts', () => {
    expect(popupNodeStyle('heading', { fontSize: 40, weight: 'heavy' })).toMatchObject({ fontSize: '40px', fontWeight: '800' });
    expect(popupNodeStyle('text', { variant: 'badge', align: 'center', background: '#d5001c' })).toMatchObject({ display: 'table', margin: '0 auto 12px', backgroundColor: '#d5001c' });
    expect(popupNodeStyle('container', { background: '#112233', backgroundEnd: '#445566' }).backgroundImage).toBe('linear-gradient(135deg, #112233, #445566)');
    expect(popupNodeStyle('columns', { count: 2, ratio: 'narrow_first', gap: 0 })).toMatchObject({ gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)', gap: '0px' });
    expect(popupNodeStyle('image', { fill: true })).toMatchObject({ height: '0', minHeight: '100%' });
  });
  it('lets nothing from a document through as CSS of its own', () => {
    const evil = 'red;background:url(https://evil.example)';
    const props = { align: evil, color: evil, background: evil, backgroundEnd: evil, borderRadius: evil, padding: evil, fontSize: evil, weight: evil, variant: evil, font: evil, vertical: evil, ratio: evil, gap: evil, height: evil, size: evil, count: evil };
    for (const type of ['heading', 'text', 'button', 'image', 'container', 'columns']) expect(JSON.stringify(popupNodeStyle(type, props))).not.toContain('evil');
    for (const key of ['constructor', '__proto__', 'toString']) expect(popupNodeStyle('container', { font: key })).toEqual({});
    expect(popupLook({ font: evil, width: evil, background: '#000000', backgroundEnd: evil })).toEqual({ background: '#000000', color: '#ffffff', tone: 'dark', vars: {} });
  });
});
