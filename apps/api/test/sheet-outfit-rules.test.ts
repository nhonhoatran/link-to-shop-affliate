import { describe, expect, it } from 'vitest';
import type { ProductInput } from '@under30ss/shared';
import { MAPPING_ALIASES, MAPPING_REQUIRED, OUTFIT_ALIASES, OUTFIT_REQUIRED } from '../src/services/sheet-import/sheet-aliases';
import { readSheetTable } from '../src/services/sheet-import/sheet-table';
import { mergeIssues } from '../src/services/sheet-sync/sheet-outfit-issues';
import { parseItemTab } from '../src/services/sheet-sync/sheet-outfit-item-rows';
import { crossRowIssues, publishBlockers } from '../src/services/sheet-sync/sheet-outfit-rules';
import { parseOutfitCode, parseOutfitTab } from '../src/services/sheet-sync/sheet-outfit-rows';
import { DRIVE_A, DRIVE_B, sampleGrids, setOutfitCells, type OutfitGrids } from './helpers/sheet-outfit-test-kit';

const WORDS = ['Đã đăng'];
const product = (code: string): ProductInput => ({ code, name: `Product ${code}`, affiliateUrl: '', imageUrl: `https://cdn.shop.test/${code}.jpg` });
const PRODUCTS = new Map(['P01', 'P02', 'P03', 'P04'].map((code) => [code, product(code)]));

const parse = (grids: OutfitGrids) => {
  const outfits = parseOutfitTab(readSheetTable(grids.outfit, OUTFIT_ALIASES, OUTFIT_REQUIRED), WORDS);
  const items = parseItemTab(
    readSheetTable(grids.outfitProduct, MAPPING_ALIASES, [...MAPPING_REQUIRED, 'outfitNumber']),
    outfits.presentNumbers,
    new Set(outfits.rows.map((row) => row.number)),
    PRODUCTS,
  );
  return { outfits, items };
};

describe('outfit tab rows', () => {
  it('reads the real sample: codes, Drive ids, status words', () => {
    const { outfits } = parse(sampleGrids());
    expect(outfits.rows.map((row) => [row.key, row.wantsPublished, row.image?.driveId])).toEqual([
      ['#14', true, DRIVE_A],
      ['#15', false, DRIVE_A],
      ['#16', false, DRIVE_B],
    ]);
    expect(outfits.statusValues).toEqual([
      { tab: 'outfit', value: 'Đã đăng', count: 1, published: true },
      { tab: 'outfit', value: 'Đã làm HTML, chưa đăng', count: 1, published: false },
      { tab: 'outfit', value: 'Chưa làm HTML, chưa đăng', count: 1, published: false },
    ]);
    expect(outfits.issues).toEqual([]);
  });

  it('accepts "#14" and "14" only', () => {
    expect(parseOutfitCode('#14')).toBe(14);
    expect(parseOutfitCode(' 14 ')).toBe(14);
    for (const bad of ['', 'abc', '#', '#0', '14a', '#-3']) expect(parseOutfitCode(bad)).toBeNull();
  });

  it('drops a bad or duplicated code, but a dropped row is still present (not "removed")', () => {
    const grids = sampleGrids();
    grids.outfit.push(['', 'No code', '', '', '', '', '', '', ''], ['#14', 'Again', '', '', '', '', '', '', '']);
    const { outfits } = parse(grids);
    expect(outfits.rows.map((row) => row.key)).toEqual(['#15', '#16']);
    expect(outfits.presentNumbers.has(14)).toBe(true);
    expect(outfits.errorRows).toBe(3);
    const merged = mergeIssues(outfits.issues);
    expect(merged.map((issue) => [issue.code, issue.key])).toEqual([['sheet-row-error', ''], ['sheet-row-error', '#14']]);
    expect(merged[1]!.message).toMatch(/trùng/);
  });

  it('keeps a row with a non-Drive link as a problem to report only for new outfits', () => {
    const grids = sampleGrids();
    setOutfitCells(grids, '#16', { 2: 'sẽ có sau' });
    const row = parse(grids).outfits.rows.find((candidate) => candidate.key === '#16')!;
    expect(row.image).toBeUndefined();
    expect(row.imageProblem).toMatch(/Google Drive/);
  });
});

describe('cross-row rules', () => {
  it('flags #14 and #15 as duplicate content, each naming the other', () => {
    const { outfits, items } = parse(sampleGrids());
    const issues = crossRowIssues(outfits.rows, items.byOutfit, items.rowCount);
    const duplicates = issues.filter((issue) => issue.code === 'sheet-duplicate-content');
    expect(duplicates.map((issue) => [issue.key, issue.severity])).toEqual([['#14', 'warning'], ['#15', 'warning']]);
    expect(duplicates[0]!.message).toContain('#15');
    expect(issues.filter((issue) => issue.key === '#16')).toEqual([]);
  });

  it('reports a wrong item count and a page number that differs from the code as info', () => {
    const grids = sampleGrids();
    setOutfitCells(grids, '#16', { 3: 'under30ss.vn/17', 7: '4' });
    const { outfits, items } = parse(grids);
    const info = crossRowIssues(outfits.rows, items.byOutfit, items.rowCount).filter((issue) => issue.key === '#16');
    expect(info.map((issue) => issue.severity)).toEqual(['info', 'info']);
    expect(info[0]!.message).toMatch(/Số món/);
    expect(info[1]!.message).toMatch(/Link trang/);
  });
});

describe('item tab rows', () => {
  it('reads the real sample', () => {
    const { items } = parse(sampleGrids());
    expect(items.validRows).toBe(7);
    expect(items.byOutfit.get(14)!.map((row) => row.input.anchor)).toEqual([{ x: 50.3, y: 22.5 }, { x: 48, y: 61 }, { x: 35.9, y: 70 }]);
    expect(items.issues).toEqual([]);
  });

  it('rejects unknown outfit, unknown product, repeated pair and out-of-range coordinates', () => {
    const grids = sampleGrids();
    grids.outfitProduct.push(
      ['#99', 'P01', '', '', '', 'x', '', '10%', '10%'],
      ['#16', 'P99', '', '', '', 'x', '', '10%', '10%'],
      ['#16', 'P04', '', '', '', 'x', '', '10%', '10%'],
      ['#14', 'P04', '', '', '', 'x', '', '150%', '10%'],
    );
    const { items } = parse(grids);
    expect(items.errorRows).toBe(4);
    expect(items.issues.map((issue) => issue.message)).toEqual([
      'Mã outfit #99 không có trong tab outfit',
      'Mã SP P99 không có trong danh mục (tab sản phẩm)',
      expect.stringMatching(/nhiều lần/),
      expect.stringMatching(/Tọa độ/),
    ]);
    expect(items.issues.every((issue) => issue.code === 'sheet-row-error' && issue.tab === 'outfitProduct')).toBe(true);
    // The repeated pair keeps the first row; the code stays "listed" even when its row failed.
    expect(items.byOutfit.get(16)).toHaveLength(1);
    expect(items.listedCodes.get(14)!.has('P04')).toBe(true);
  });

  it('warns on a missing X or Y but keeps the row', () => {
    const grids = sampleGrids();
    grids.outfitProduct[1] = ['#14', 'P01', '', '', '', 'x', '', '50%', ''];
    grids.outfitProduct[2] = ['#14', 'P02', '', '', '', 'x', '', '', ''];
    const { items } = parse(grids);
    expect(items.errorRows).toBe(0);
    expect(items.byOutfit.get(14)).toHaveLength(3);
    expect(items.issues.map((issue) => [issue.severity, issue.key])).toEqual([['warning', '#14/P01'], ['warning', '#14/P02']]);
  });
});

describe('publishBlockers', () => {
  const body = { slug: 'x-1', title: 'X', modelImage: { key: 'public/model/a.webp', width: 10, height: 10 } };
  const item = { id: 'i', name: 'Blazer', image: { key: 'public/item/a.webp', width: 10, height: 10 }, side: 'left' as const, order: 0, affiliateUrl: '' };

  it('names the item without an anchor, and passes hidden or anchored items', () => {
    expect(publishBlockers({ ...body, items: [item] })).toEqual([expect.stringContaining('Món "Blazer": thiếu điểm neo (X/Y)')]);
    expect(publishBlockers({ ...body, items: [{ ...item, hidden: true }, { ...item, id: 'j', anchor: { x: 1, y: 2 } }] })).toEqual([]);
  });
});

describe('Link trang check', () => {
  it('compares only a bare number, never the digits at the end of a slug', () => {
    const grids = sampleGrids();
    setOutfitCells(grids, '#15', { 3: 'under30ss.vn/mua-he-2026' });
    setOutfitCells(grids, '#16', { 3: 'under30ss.vn/17' });
    const { outfits, items } = parse(grids);
    const info = crossRowIssues(outfits.rows, items.byOutfit, items.rowCount).filter((issue) => issue.message.includes('Link trang'));
    expect(info.map((issue) => issue.key)).toEqual(['#16']);
  });
});
