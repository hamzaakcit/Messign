import { isFieldOverriddenAt, resolveResponsiveProps } from '../../engage/popupEditor/responsiveOverrides';

describe('resolveResponsiveProps', () => {
  it('desktop: hidden/fontSize/widthPercent default; align/padding read from base props when present', () => {
    const resolved = resolveResponsiveProps({ align: 'center', padding: 20 }, undefined, 'desktop');
    expect(resolved).toEqual({ hidden: false, align: 'center', fontSize: undefined, padding: 20, widthPercent: undefined });
  });

  it('desktop: align/padding are undefined when the node type has no such base prop', () => {
    const resolved = resolveResponsiveProps({ text: 'hello' }, undefined, 'desktop');
    expect(resolved.align).toBeUndefined();
    expect(resolved.padding).toBeUndefined();
  });

  it('tablet with no override of its own cascades straight through from desktop', () => {
    const resolved = resolveResponsiveProps({ align: 'left', padding: 10 }, undefined, 'tablet');
    expect(resolved).toEqual({ hidden: false, align: 'left', fontSize: undefined, padding: 10, widthPercent: undefined });
  });

  it('tablet override replaces only the fields it sets, leaving the rest cascaded from desktop', () => {
    const resolved = resolveResponsiveProps(
      { align: 'left', padding: 10 },
      { tablet: { hidden: true } },
      'tablet',
    );
    expect(resolved).toEqual({ hidden: true, align: 'left', fontSize: undefined, padding: 10, widthPercent: undefined });
  });

  it("mobile with no override of its own inherits tablet's resolved value, not desktop directly", () => {
    const resolved = resolveResponsiveProps(
      { align: 'left' },
      { tablet: { align: 'center', fontSize: 14 } },
      'mobile',
    );
    expect(resolved.align).toBe('center');
    expect(resolved.fontSize).toBe(14);
  });

  it('mobile override wins over tablet\'s own override for the same field', () => {
    const resolved = resolveResponsiveProps(
      {},
      { tablet: { widthPercent: 80 }, mobile: { widthPercent: 100 } },
      'mobile',
    );
    expect(resolved.widthPercent).toBe(100);
  });

  it('never mutates the inputs', () => {
    const baseProps = { align: 'left' as const };
    const responsive = { tablet: { hidden: true } };
    resolveResponsiveProps(baseProps, responsive, 'tablet');
    expect(baseProps).toEqual({ align: 'left' });
    expect(responsive).toEqual({ tablet: { hidden: true } });
  });
});

describe('isFieldOverriddenAt', () => {
  it('is always false at desktop', () => {
    expect(isFieldOverriddenAt({ tablet: { hidden: true } }, 'desktop', 'hidden')).toBe(false);
  });

  it('is true only for a field the given breakpoint actually sets, not an inherited one', () => {
    const responsive = { tablet: { hidden: true } };
    expect(isFieldOverriddenAt(responsive, 'tablet', 'hidden')).toBe(true);
    expect(isFieldOverriddenAt(responsive, 'tablet', 'align')).toBe(false);
    expect(isFieldOverriddenAt(responsive, 'mobile', 'hidden')).toBe(false);
  });

  it('is false with no responsive block at all', () => {
    expect(isFieldOverriddenAt(undefined, 'tablet', 'hidden')).toBe(false);
  });
});
