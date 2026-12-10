import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AffiliateSheetClient, ProductMetrics, SheetSnapshot } from '../src/services/affiliate-metrics/affiliate-metrics-types';
import { refreshAffiliateSheet } from '../src/services/affiliate-metrics/affiliate-sheet-refresh-service';
import { fetchTikTokMetrics } from '../src/services/affiliate-metrics/tiktok-metrics-extractor';

vi.mock('../src/services/affiliate-metrics/tiktok-metrics-extractor', () => ({ fetchTikTokMetrics: vi.fn() }));

const URL = 'https://www.tiktok.com/view/product/123';
const METRICS: ProductMetrics = {
  productId: '123', sourceUrl: URL, title: 'Áo', price: 100000, priceMax: 100000, sold: 17, stock: 6,
  skus: [{ id: 'sku-1', attributes: ['Size: M'], price: 100000, stock: 6 }], warnings: [],
};

const snapshot = (): SheetSnapshot => ({
  sheetId: 7,
  title: '0. product',
  values: [
    ['Mã SP', 'Tên sản phẩm', 'Link affiliate', 'Hình ảnh', 'Giá (đ)', 'Đã bán', 'Hoa hồng', 'Tồn kho', 'Ghi chú tồn kho'],
    ['P1', 'Áo', URL, '', 90000, 10, 10800, 8, 'Ghi chú của người dùng'],
  ],
  formulas: [[], ['P1', 'Áo', URL, '', '90000', '10', '=E2*0.12', '8', 'Ghi chú của người dùng']],
  rawValues: [[], ['P1', 'Áo', URL, '', 90000, 10, '=E2*0.12', 8, 'Ghi chú của người dùng']],
});

const setup = (initial: SheetSnapshot, current = structuredClone(initial), verifyOverride?: SheetSnapshot) => {
  let readCount = 0;
  const writes: Array<{ range: string; values: Array<Array<string | number>> }> = [];
  const readFirstSheet = vi.fn(async () => structuredClone(++readCount === 1 ? current : verifyOverride ?? current));
  const writeValues = vi.fn(async (data: typeof writes) => {
    writes.push(...structuredClone(data));
    for (const entry of data) {
      const match = /!([A-Z]+)(\d+)$/.exec(entry.range);
      if (!match) throw new Error(`Unexpected range: ${entry.range}`);
      const column = [...match[1]!].reduce((number, letter) => number * 26 + letter.charCodeAt(0) - 64, 0) - 1;
      const row = Number(match[2]) - 1;
      current.values[row]![column] = entry.values[0]![0]!;
      if (current.formulas?.[row]) current.formulas[row]![column] = String(entry.values[0]![0]);
      if (current.rawValues?.[row]) current.rawValues[row]![column] = entry.values[0]![0]!;
    }
  });
  const client: AffiliateSheetClient = { readFirstSheet, writeValues };
  return { client, current, writes, readFirstSheet, writeValues };
};

beforeEach(() => {
  vi.mocked(fetchTikTokMetrics).mockReset();
  vi.mocked(fetchTikTokMetrics).mockResolvedValue(structuredClone(METRICS));
});

describe('affiliate sheet refresh writes', () => {
  it('defaults to a reviewable dry run without changing any cells', async () => {
    const initial = snapshot();
    const fake = setup(initial);
    const report = await refreshAffiliateSheet(fake.client, initial, false, {}, 'spreadsheet-id');
    expect(report).toMatchObject({ spreadsheetId: 'spreadsheet-id', sheet: '0. product', applied: false, writtenCells: 0 });
    expect(report.rows[0]).toMatchObject({ row: 2, code: 'P1', status: 'ready', metrics: { price: 100000, sold: 17, stock: 6 } });
    expect(report.rows[0]!.writes).toHaveLength(3);
    expect(fake.readFirstSheet).not.toHaveBeenCalled();
    expect(fake.writeValues).not.toHaveBeenCalled();
    expect(initial).toEqual(snapshot());
  });

  it('updates only changed metric cells, then reads them back, preserving commission and notes', async () => {
    const initial = snapshot();
    initial.values[1]![4] = '100.000';
    initial.values[1]![7] = 6;
    initial.formulas![1]![4] = '100000';
    initial.formulas![1]![7] = '6';
    initial.rawValues![1]![4] = 100000;
    initial.rawValues![1]![7] = 6;
    const fake = setup(initial);
    const report = await refreshAffiliateSheet(fake.client, initial, true);
    expect(fake.writes).toEqual([{ range: "'0. product'!F2", values: [[17]] }]);
    expect(report).toMatchObject({ applied: true, writtenCells: 1, rows: [{ status: 'updated' }] });
    expect(fake.readFirstSheet).toHaveBeenCalledTimes(2);
    expect(fake.current.formulas![1]![6]).toBe('=E2*0.12');
    expect(fake.current.values[1]![8]).toBe('Ghi chú của người dùng');
  });

  it('marks an already matching row unchanged and writes no numeric cells', async () => {
    const initial = snapshot();
    initial.values[1]![4] = 100000;
    initial.values[1]![5] = 17;
    initial.values[1]![7] = 6;
    initial.rawValues![1]![4] = 100000;
    initial.rawValues![1]![5] = 17;
    initial.rawValues![1]![7] = 6;
    const fake = setup(initial);
    const report = await refreshAffiliateSheet(fake.client, initial, true);
    expect(fake.writes).toEqual([]);
    expect(report).toMatchObject({ writtenCells: 0, rows: [{ status: 'unchanged', writes: [] }] });
  });

  it('does not report success if a written value cannot be read back', async () => {
    const initial = snapshot();
    const fake = setup(initial, structuredClone(initial), structuredClone(initial));
    await expect(refreshAffiliateSheet(fake.client, initial, true)).rejects.toThrow(/xác minh|read.?back/i);
    expect(fake.writes).toHaveLength(3);
  });

  it('does not trust a matching display when numeric read-back differs', async () => {
    const initial = snapshot();
    const verified = structuredClone(initial);
    verified.values[1]![4] = 100000;
    verified.values[1]![5] = 17;
    verified.values[1]![7] = 6;
    verified.rawValues![1]![4] = 99999;
    const fake = setup(initial, structuredClone(initial), verified);
    await expect(refreshAffiliateSheet(fake.client, initial, true)).rejects.toThrow(/xác minh|read.?back/i);
  });

  it('uses exact raw values instead of treating formatting punctuation as digits', async () => {
    const initial = snapshot();
    initial.values[1]![4] = '100.000';
    initial.values[1]![5] = '17,0';
    initial.values[1]![7] = '6 tồn';
    initial.rawValues![1]![4] = 100000;
    initial.rawValues![1]![5] = 17;
    initial.rawValues![1]![7] = 6;
    const fake = setup(initial);
    const report = await refreshAffiliateSheet(fake.client, initial, true);
    expect(fake.writes).toEqual([]);
    expect(report.rows[0]).toMatchObject({ status: 'unchanged' });
  });

  it.each(['sheet', 'row'] as const)('refuses successful verification when %s identity changes after the write', async (change) => {
    const initial = snapshot();
    const verified = structuredClone(initial);
    verified.values[1]![4] = 100000;
    verified.values[1]![5] = 17;
    verified.values[1]![7] = 6;
    verified.rawValues![1]![4] = 100000;
    verified.rawValues![1]![5] = 17;
    verified.rawValues![1]![7] = 6;
    if (change === 'sheet') verified.sheetId = 99;
    else {
      verified.values[1]![0] = 'P2';
      verified.rawValues![1]![0] = 'P2';
    }
    const fake = setup(initial, structuredClone(initial), verified);
    await expect(refreshAffiliateSheet(fake.client, initial, true)).rejects.toThrow();
  });
});

describe('affiliate sheet edit conflicts', () => {
  it('protects the entire row when its last metric cell contains a formula', async () => {
    const initial = snapshot();
    const current = structuredClone(initial);
    initial.formulas![1]![7] = '=SUM(A10:A20)';
    current.formulas![1]![7] = '=SUM(A10:A20)';
    initial.rawValues![1]![7] = '=SUM(A10:A20)';
    current.rawValues![1]![7] = '=SUM(A10:A20)';
    const fake = setup(initial, current);
    const report = await refreshAffiliateSheet(fake.client, initial, true);
    expect(fake.writes).toEqual([]);
    expect(report.rows[0]).toMatchObject({ status: 'conflict', writes: [] });
  });

  it.each(['code', 'link', 'metric'] as const)('preserves a user edit to the %s made during the fetch', async (change) => {
    const initial = snapshot();
    const current = structuredClone(initial);
    if (change === 'code') {
      current.values[1]![0] = 'P2';
      current.rawValues![1]![0] = 'P2';
    }
    if (change === 'link') {
      current.values[1]![2] = 'https://www.tiktok.com/view/product/999';
      current.rawValues![1]![2] = 'https://www.tiktok.com/view/product/999';
    }
    if (change === 'metric') {
      current.values[1]![7] = 123;
      current.formulas![1]![7] = '123';
      current.rawValues![1]![7] = 123;
    }
    const fake = setup(initial, current);
    const report = await refreshAffiliateSheet(fake.client, initial, true);
    expect(fake.writes).toEqual([]);
    expect(report.rows[0]).toMatchObject({ status: 'conflict', writes: [] });
  });

  it('detects a formula replaced with a plain value after the initial read', async () => {
    const initial = snapshot();
    initial.formulas![1]![4] = '=90000';
    initial.rawValues![1]![4] = '=90000';
    const current = structuredClone(initial);
    current.formulas![1]![4] = '90000';
    current.rawValues![1]![4] = 90000;
    const fake = setup(initial, current);
    const report = await refreshAffiliateSheet(fake.client, initial, true);
    expect(fake.writes).toEqual([]);
    expect(report.rows[0]).toMatchObject({ status: 'conflict' });
  });

  it('refuses to write when the first tab is replaced by a different sheet id', async () => {
    const initial = snapshot();
    const current = structuredClone(initial);
    current.sheetId = 99;
    const fake = setup(initial, current);
    const report = await refreshAffiliateSheet(fake.client, initial, true);
    expect(report).toMatchObject({ writtenCells: 0, rows: [{ status: 'conflict', writes: [] }] });
    expect(fake.writes).toEqual([]);
  });

  it('refuses to use stale numeric column positions after headers move', async () => {
    const initial = snapshot();
    const current = structuredClone(initial);
    [current.values[0]![4], current.values[0]![7]] = [current.values[0]![7]!, current.values[0]![4]!];
    [current.values[1]![4], current.values[1]![7]] = [current.values[1]![7]!, current.values[1]![4]!];
    const fake = setup(initial, current);
    const report = await refreshAffiliateSheet(fake.client, initial, true);
    expect(report).toMatchObject({ writtenCells: 0, rows: [{ status: 'conflict', writes: [] }] });
    expect(fake.writes).toEqual([]);
  });

  it('rejects duplicate required headers instead of choosing an ambiguous target column', async () => {
    const initial = snapshot();
    initial.values[0]!.push('Tồn kho');
    const fake = setup(initial);
    await expect(refreshAffiliateSheet(fake.client, initial, true)).rejects.toThrow();
    expect(fake.writes).toEqual([]);
  });
});

describe('affiliate sheet unsupported or unavailable sources', () => {
  it('leaves unsupported links and failed fetches untouched and reports each row', async () => {
    const initial = snapshot();
    initial.values.push(['P2', 'Quần', 'https://routine.vn/product/2', '', 200000, 4, '', 10]);
    vi.mocked(fetchTikTokMetrics).mockRejectedValueOnce(new Error('TikTok trả HTTP 403'));
    const fake = setup(initial);
    const report = await refreshAffiliateSheet(fake.client, initial, true);
    expect(report.rows.map((row) => row.status)).toEqual(['error', 'error']);
    expect(fake.writes).toEqual([]);
    expect(vi.mocked(fetchTikTokMetrics)).toHaveBeenCalledTimes(1);
    expect(initial.values[2]![7]).toBe(10);
  });
});
