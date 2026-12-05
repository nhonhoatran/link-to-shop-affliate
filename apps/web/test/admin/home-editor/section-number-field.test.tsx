import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { FieldSpec } from '@/components/admin/home-editor/field-spec-types';
import { SectionFields } from '@/components/admin/home-editor/section-fields';

const specs: readonly FieldSpec[] = [{ kind: 'number', name: 'count', label: 'Số ảnh hiển thị', min: 1, max: 30 }];

const renderField = (value: unknown) => {
  const onChange = vi.fn();
  render(<SectionFields specs={specs} values={{ count: value }} path="" idPrefix="s0" errors={{}} onChange={onChange} />);
  return { input: screen.getByLabelText('Số ảnh hiển thị'), onChange };
};

describe('home section number field', () => {
  it('stores whole numbers typed with Vietnamese thousands separators', () => {
    const { input, onChange } = renderField(6);
    expect(input).toHaveValue('6');
    fireEvent.change(input, { target: { value: '1.200' } });
    expect(onChange).toHaveBeenLastCalledWith({ count: 1200 });
  });

  it('removes the value when cleared and keeps other text as typed for the schema to flag', () => {
    const { input, onChange } = renderField(6);
    fireEvent.change(input, { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith({ count: undefined });
    fireEvent.change(input, { target: { value: '1,5' } });
    expect(onChange).toHaveBeenLastCalledWith({ count: '1,5' });
  });

  it('shows text that is not a number yet instead of blanking the field', () => {
    const { input } = renderField('1,5');
    expect(input).toHaveValue('1,5');
  });
});
