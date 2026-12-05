import { describe, expect, it } from 'vitest';
import { buildImportCommitContent, draftFromAnalysis, draftIssueLabel, newDraftItem, normalizeOrders, patchDraftItem, pixelCrop } from './poster-draft-helpers';
import { POSTER_ANALYSIS_VERSION, posterAnalysisSchema } from './poster-analysis-schema';
import type { DesktopDraftItem } from './desktop-session-schema';

const analysis = (overrides: Record<string, unknown> = {}) => posterAnalysisSchema.parse({ version: POSTER_ANALYSIS_VERSION, status: 'ready',
  title: null, description: null, modelCrop: { x: 30, y: 5, width: 40, height: 90 }, reviewReasons: [],
  items: [{ id: 'one', name: 'Áo', subtitle: null, description: null, side: 'left', order: 0,
    crop: { x: 0, y: 0, width: 20, height: 20 }, sourceAnchor: { x: 40, y: 40 }, reviewReasons: [] }], ...overrides });
const item = (id: string, side: 'left' | 'right', order: number): DesktopDraftItem => ({ ...newDraftItem([]), id, side, order });

describe('draftFromAnalysis', () => {
  it('derives the title from the file name without any path or extension, with no node path module', () => {
    expect(draftFromAnalysis(analysis(), 'Chuyến đi cuối tuần.png').title).toBe('Chuyến đi cuối tuần');
    expect(draftFromAnalysis(analysis(), 'C:\\photos\\a.b.jpg').title).toBe('a.b');
    expect(draftFromAnalysis(analysis(), '/photos/.hidden').title).toBe('.hidden');
  });
  it('prefers the analysed title, avoids reserved slugs and fills blanks', () => {
    const draft = draftFromAnalysis(analysis({ title: 'Feed', description: 'Mô tả' }), 'x.png');
    expect(draft.slug).toBe('look-feed');
    expect(draft.collection).toEqual({ name: 'Feed', slug: 'look-feed', description: 'Mô tả' });
    expect(draft.items[0]).toMatchObject({ name: 'Áo', subtitle: '', description: '', affiliateUrl: '' });
  });
});

describe('draft item helpers', () => {
  it('creates items on the left column at the next order with a unique id', () => {
    const first = newDraftItem([]);
    const second = newDraftItem([first]);
    expect(second.order).toBe(1);
    expect(second.id).not.toBe(first.id);
  });
  it('normalises orders per column and moves an item between columns', () => {
    const items = [item('a', 'left', 5), item('b', 'left', 9), item('c', 'right', 3)];
    expect(normalizeOrders(items).map((entry) => entry.order)).toEqual([0, 1, 0]);
    const moved = patchDraftItem(items, 'a', { side: 'right', order: 0 });
    expect(moved.find((entry) => entry.id === 'a')).toMatchObject({ side: 'right', order: 0 });
    expect(moved.find((entry) => entry.id === 'c')?.order).toBe(1);
    expect(patchDraftItem(items, 'missing', { name: 'x' })).toBe(items);
    expect(patchDraftItem(items, 'a', { name: 'Áo' }).find((entry) => entry.id === 'a')?.name).toBe('Áo');
  });
  it('labels issue paths for humans', () => {
    expect(draftIssueLabel(['items', 0, 'name'], 'Cần tên món')).toBe('Món → 1 → Tên: Cần tên món');
  });
});

describe('pixelCrop', () => {
  it('clamps to the image and keeps at least one pixel', () => {
    expect(pixelCrop({ x: 0, y: 0, width: 100, height: 100 }, 7, 5)).toEqual({ left: 0, top: 0, width: 7, height: 5 });
    expect(pixelCrop({ x: 90, y: 90, width: 10, height: 10 }, 7, 5)).toEqual({ left: 6, top: 4, width: 1, height: 1 });
    expect(() => pixelCrop({ x: 99, y: 0, width: 2, height: 10 }, 7, 5)).toThrow();
  });
});

describe('buildImportCommitContent', () => {
  const draft = () => draftFromAnalysis(analysis({ title: 'Look hè' }), 'x.png');
  it('builds the import payload from an approved draft and the uploaded media ids', () => {
    const content = buildImportCommitContent({ draft: draft(), modelMediaId: 'model-1', itemMediaIds: { one: 'item-1' } });
    expect(content.outfit.modelMediaId).toBe('model-1');
    expect(content.collection.coverMediaId).toBe('model-1');
    expect(content.outfit.items[0]).toMatchObject({ id: 'one', mediaId: 'item-1' });
  });
  it('fails when media is missing or the draft is not approvable', () => {
    expect(() => buildImportCommitContent({ draft: draft(), modelMediaId: null, itemMediaIds: { one: 'item-1' } })).toThrow('ảnh người mẫu');
    expect(() => buildImportCommitContent({ draft: draft(), modelMediaId: 'model-1', itemMediaIds: {} })).toThrow('ảnh món');
    expect(() => buildImportCommitContent({ draft: { ...draft(), title: '' }, modelMediaId: 'model-1', itemMediaIds: { one: 'i' } })).toThrow();
  });
});
