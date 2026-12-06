import { describe, expect, it } from 'vitest';
import { anchorToRatio, buildMappingTsv, MAPPING_TSV_HEADER, type MappingItem } from '@/lib/ops/ops-mapping-tsv';

const item = (overrides: Partial<MappingItem> = {}): MappingItem => ({ name: 'Áo', side: 'left', order: 0, ...overrides });
const lines = (tsv: string) => tsv.split('\n').map((line) => line.split('\t'));

describe('anchorToRatio', () => {
  it('turns percent into a 0-1 ratio rounded to three decimals', () => {
    expect(anchorToRatio(50.3)).toBe('0.503');
    expect(anchorToRatio(0)).toBe('0');
    expect(anchorToRatio(100)).toBe('1');
    expect(anchorToRatio(33.3333)).toBe('0.333');
  });
});

describe('buildMappingTsv', () => {
  it('starts with the SOP header', () => {
    expect(buildMappingTsv(15, []).split('\n')).toEqual([MAPPING_TSV_HEADER.join('\t')]);
    expect(MAPPING_TSV_HEADER.join('\t')).toBe('Mã outfit\tMã SP\tBiến thể\tThứ tự\tTên hiển thị\tCó trên lookbook\tBên\tX\tY');
  });

  it('writes one row per item, hidden ones flagged "Không", empty X/Y without an anchor', () => {
    const rows = lines(
      buildMappingTsv(15, [
        item({ productCode: 'P1', variant: 'Kem', name: 'Blazer', anchor: { x: 50.3, y: 22.25 } }),
        item({ productCode: 'P23', name: 'Ẩn', order: 1, hidden: true }),
      ]),
    );
    expect(rows[1]).toEqual(['15', 'P1', 'Kem', '1', 'Blazer', 'Có', 'trái', '0.503', '0.223']);
    expect(rows[2]).toEqual(['15', 'P23', '', '2', 'Ẩn', 'Không', 'trái', '', '']);
  });

  it('numbers the order 1..n in reading order (left column, then right), regardless of stored order values', () => {
    const rows = lines(
      buildMappingTsv(7, [
        item({ name: 'R2', side: 'right', order: 9 }),
        item({ name: 'L2', order: 5 }),
        item({ name: 'R1', side: 'right', order: 3 }),
        item({ name: 'L1', order: 2 }),
      ]),
    ).slice(1);
    expect(rows.map((row) => [row[4], row[3], row[6]])).toEqual([
      ['L1', '1', 'trái'],
      ['L2', '2', 'trái'],
      ['R1', '3', 'phải'],
      ['R2', '4', 'phải'],
    ]);
  });

  it('keeps tabs and line breaks out of the cells and leaves the outfit code empty without a number', () => {
    const [, row] = lines(buildMappingTsv(undefined, [item({ name: 'Áo\tdài\nxanh' })]));
    expect(row).toHaveLength(9);
    expect(row![0]).toBe('');
    expect(row![4]).toBe('Áo dài xanh');
  });
});

describe('buildMappingTsv formula safety', () => {
  it.each(['=IMAGE("https://x/")', '+1', '-2', '@SUM(A1)'])('prefixes text cells starting with %j with an apostrophe', (text) => {
    const rows = lines(buildMappingTsv(1, [item({ name: text, variant: text, productCode: 'P1' })]));
    expect(rows[1]![2]).toBe(`'${text}`);
    expect(rows[1]![4]).toBe(`'${text}`);
    expect(rows[1]![1]).toBe('P1');
  });

  it('leaves ordinary text and numbers alone', () => {
    const rows = lines(buildMappingTsv(1, [item({ name: 'Áo = đẹp', variant: 'Đen' })]));
    expect(rows[1]![4]).toBe('Áo = đẹp');
    expect(rows[1]![2]).toBe('Đen');
    expect(rows[1]![3]).toBe('1');
  });
});
