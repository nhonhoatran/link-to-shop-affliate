import { describe, expect, it } from 'vitest';
import { outfitInputSchema } from '@under30ss/shared';
import { editorReducer, fromAdminOutfit, isDirty, snapshotOf, toOutfitInput } from '@/hooks/admin/editor-state';
import { makeAdminOutfit } from './admin-outfit-fixture';

const withNumber = (number?: number) => fromAdminOutfit(makeAdminOutfit((outfit) => void (number && (outfit.number = number))));
const setNumber = (state: ReturnType<typeof withNumber>, value: string) =>
  editorReducer(state, { type: 'field', field: 'number', value });

describe('editor state: outfit number', () => {
  it('leaves number out when there is none and none was stored', () => {
    expect('number' in toOutfitInput(withNumber())).toBe(false);
  });

  it('sends the typed number and is dirty until saved', () => {
    const state = setNumber(withNumber(), ' 15 ');
    expect(toOutfitInput(state).number).toBe(15);
    expect(isDirty(state)).toBe(true);
    const saved = editorReducer(state, { type: 'saved', status: state.status, snapshot: snapshotOf(state) });
    expect(isDirty(saved)).toBe(false);
    expect(saved.initialNumber).toBe('15');
  });

  it('sends number null when a stored number is cleared, and nothing after that was saved', () => {
    const cleared = setNumber(withNumber(15), '');
    expect(toOutfitInput(cleared).number).toBeNull();
    expect(isDirty(cleared)).toBe(true);
    const saved = editorReducer(cleared, { type: 'saved', status: cleared.status, snapshot: snapshotOf(cleared) });
    expect(saved.initialNumber).toBe('');
    expect('number' in toOutfitInput(saved)).toBe(false);
    expect(isDirty(saved)).toBe(false);
  });

  it('turns text that is not a whole number into a value the schema rejects', () => {
    for (const text of ['abc', '1.5', '0']) {
      const { number: _n, ...rest } = toOutfitInput(setNumber(withNumber(), text));
      const parsed = outfitInputSchema.safeParse({ ...rest, number: toOutfitInput(setNumber(withNumber(), text)).number });
      expect(parsed.success).toBe(false);
    }
  });
});

describe('editor state: item operations fields', () => {
  it('starts new items with empty operations fields and leaves them out of the input', () => {
    const state = editorReducer(withNumber(), { type: 'addItem', id: 'new', image: makeAdminOutfit().items[0]!.image });
    const item = state.items.find((entry) => entry.id === 'new')!;
    expect(item).toMatchObject({ productCode: '', variant: '', price: '', isFlashSale: false, hidden: false, promptHint: '' });
    const sent = toOutfitInput(state).items.find((entry) => entry.id === 'new')!;
    for (const key of ['productCode', 'variant', 'price', 'isFlashSale', 'hidden', 'promptHint']) expect(key in sent).toBe(false);
  });

  it('round-trips stored fields and parses the price text', () => {
    const outfit = makeAdminOutfit((o) => {
      Object.assign(o.items[0]!, { productCode: 'P23', variant: 'Kem / M', price: 289000, isFlashSale: true, hidden: true, promptHint: 'cream blazer' });
    });
    const state = fromAdminOutfit(outfit);
    expect(state.items[0]).toMatchObject({ productCode: 'P23', price: '289000', isFlashSale: true, hidden: true });
    expect(isDirty(state)).toBe(false);
    expect(toOutfitInput(state).items[0]).toMatchObject({ productCode: 'P23', variant: 'Kem / M', price: 289000, isFlashSale: true, hidden: true, promptHint: 'cream blazer' });

    const typed = editorReducer(state, { type: 'updateItem', id: state.items[0]!.id, patch: { price: '289.000' } });
    expect(toOutfitInput(typed).items[0]!.price).toBe(289000);
    expect(isDirty(editorReducer(state, { type: 'updateItem', id: state.items[0]!.id, patch: { hidden: false } }))).toBe(true);
    const bad = editorReducer(state, { type: 'updateItem', id: state.items[0]!.id, patch: { price: 'abc' } });
    expect(toOutfitInput(bad).items[0]!.price).toBe(-1);
  });
});
