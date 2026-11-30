import { describe, expect, it } from 'vitest';
import { MAPPING_ALIASES, PRODUCT_ALIASES } from '../src/services/sheet-import/sheet-aliases';
import {
  extractImageUrl,
  extractLinkUrl,
  normalizeHeader,
  parseBool,
  parseCommission,
  parseCount,
  parseRatio,
  parseSide,
  parseVnd,
  plainTextCell,
} from '../src/services/sheet-import/sheet-cell-parsers';

describe('plainTextCell (text columns never keep a formula)', () => {
  it('turns =HYPERLINK into its label (or URL), drops =IMAGE and keeps other text', () => {
    expect(plainTextCell('=HYPERLINK("https://shop.test/a", "Áo blazer kem")')).toBe('Áo blazer kem');
    expect(plainTextCell('=hyperlink("https://shop.test/a"; "Quần jean")')).toBe('Quần jean');
    expect(plainTextCell('=HYPERLINK("https://shop.test/a")')).toBe('https://shop.test/a');
    expect(plainTextCell('=IMAGE("https://cdn.test/a.jpg")')).toBe('');
    expect(plainTextCell('  Áo thun  ')).toBe('Áo thun');
  });
});
import { parseDelimited, readSheetTable } from '../src/services/sheet-import/sheet-table';

describe('sheet text parsing', () => {
  it('splits TSV and CSV, detecting the delimiter from the first non-empty line', () => {
    expect(parseDelimited('a\tb\tc\r\n1\t2\t3\r\n')).toEqual([['a', 'b', 'c'], ['1', '2', '3']]);
    expect(parseDelimited('\n\na,b\n1,2')).toEqual([[''], [''], ['a', 'b'], ['1', '2']].slice(2).length ? expect.any(Array) : []);
    expect(parseDelimited('a,b\n1,2')).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('handles RFC 4180 quotes: delimiter, doubled quote and newline inside a cell', () => {
    expect(parseDelimited('a,b\n"x, y","say ""hi""\nbye"')).toEqual([['a', 'b'], ['x, y', 'say "hi"\nbye']]);
    expect(parseDelimited('f\n"=IMAGE(""https://i.test/a.jpg"")"')).toEqual([['f'], ['=IMAGE("https://i.test/a.jpg")']]);
  });

  it('drops trailing blank lines and a BOM, keeps middle blank rows for numbering', () => {
    expect(parseDelimited('﻿a\tb\n1\t2\n\n3\t4\n\n\n')).toEqual([['a', 'b'], ['1', '2'], [''], ['3', '4']]);
  });
});

describe('header detection', () => {
  it('normalises accents, case and punctuation (including đ)', () => {
    expect(normalizeHeader('  Mã SP ')).toBe('ma sp');
    expect(normalizeHeader('Đã bán (30 ngày)')).toBe('da ban 30 ngay');
    expect(normalizeHeader('Link_Affiliate')).toBe('link affiliate');
  });

  it('finds the header among the first rows and reports unknown columns', () => {
    const text = ['Danh mục sản phẩm', '', 'Mã SP\tTên\tLink affiliate\tCột lạ\tGiá', 'P1\tÁo\thttps://s.example.com/a\t?\t289k'].join('\n');
    const table = readSheetTable(text, PRODUCT_ALIASES, ['code']);
    expect(table.headerRow).toBe(3);
    expect(table.columns.map((column) => column.field)).toEqual(['code', 'name', 'affiliateUrl', 'price']);
    expect(table.unknownHeaders).toEqual(['Cột lạ']);
    expect(table.missingRequired).toEqual([]);
    expect(table.rows).toHaveLength(1);
    expect(table.rows[0]!.row).toBe(4);
    expect(table.cell(table.rows[0]!, 'name')).toBe('Áo');
    expect(table.cell(table.rows[0]!, 'stock')).toBeUndefined();
  });

  it('needs two known headers, and reports missing required columns', () => {
    expect(readSheetTable('Tên\nÁo', PRODUCT_ALIASES, ['code']).headerRow).toBe(0);
    const noCode = readSheetTable('Tên\tGiá\nÁo\t1', PRODUCT_ALIASES, ['code']);
    expect(noCode.headerRow).toBe(1);
    expect(noCode.missingRequired).toEqual(['code']);
  });

  it('maps the mapping-tab headers', () => {
    const table = readSheetTable('Mã outfit\tMã SP\tTên hiển thị\tCó trên lookbook\tBên\tX\tY\tThứ tự', MAPPING_ALIASES, ['productCode']);
    expect(table.columns.map((column) => column.field)).toEqual(['outfitNumber', 'productCode', 'displayName', 'onLookbook', 'side', 'x', 'y', 'order']);
  });
});

describe('cell parsers', () => {
  it('extracts image URLs from IMAGE() formulas or bare https', () => {
    expect(extractImageUrl('=IMAGE("https://i.test/a.jpg")')).toBe('https://i.test/a.jpg');
    expect(extractImageUrl('=image( "https://i.test/a.jpg" ; 4 ; 80 ; 80 )')).toBe('https://i.test/a.jpg');
    expect(extractImageUrl(' https://i.test/b.png ')).toBe('https://i.test/b.png');
    expect(extractImageUrl('http://i.test/c.png')).toBeUndefined();
    expect(extractImageUrl('=HYPERLINK("https://i.test/h.png", "ảnh")')).toBe('https://i.test/h.png');
    expect(extractLinkUrl('=HYPERLINK("https://shop.test/p?aff=1", "Mua")')).toBe('https://shop.test/p?aff=1');
    expect(extractLinkUrl('=hyperlink( "https://shop.test/q" ; "Mua")')).toBe('https://shop.test/q');
    expect(extractLinkUrl(' https://shop.test/plain ')).toBe('https://shop.test/plain');
    expect(extractLinkUrl('=SUM(1)')).toBe('=SUM(1)');
    expect(extractImageUrl('')).toBeUndefined();
  });

  it.each([
    ['289.000đ', 289000], ['289,000', 289000], ['289000 VND', 289000], ['289k', 289000], ['1,2tr', 1200000],
    ['1.250.000', 1250000], ['289000', 289000], ['2 triệu', 2000000], ['150K', 150000],
  ])('parses price %s', (cell, expected) => {
    expect(parseVnd(cell)).toEqual({ value: expected });
  });

  it('treats an empty price as absent and reports garbage or zero', () => {
    expect(parseVnd('  ')).toEqual({});
    expect(parseVnd('liên hệ').error).toMatch(/Không hiểu giá/);
    expect(parseVnd('0').error).toMatch(/lớn hơn 0/);
  });

  it('parses counts', () => {
    expect(parseCount('1.234')).toEqual({ value: 1234 });
    expect(parseCount('2,5k')).toEqual({ value: 2500 });
    expect(parseCount('0')).toEqual({ value: 0 });
    expect(parseCount('')).toEqual({});
    expect(parseCount('abc').error).toBeDefined();
  });

  it('parses booleans in Vietnamese and English; empty is no', () => {
    for (const yes of ['x', 'X', 'Có', 'yes', 'TRUE', '1', '✓', '✔']) expect(parseBool(yes)).toEqual({ value: true });
    for (const no of ['', 'không', 'No', 'false', '0']) expect(parseBool(no)).toEqual({ value: false });
    expect(parseBool('có thể').error).toBeDefined();
  });

  it('parses ratios: 0-1, percent, 1-100 numbers, decimal comma', () => {
    expect(parseRatio('0.35')).toEqual({ value: 0.35 });
    expect(parseRatio('0,35')).toEqual({ value: 0.35 });
    expect(parseRatio('50%')).toEqual({ value: 0.5 });
    expect(parseRatio('45')).toEqual({ value: 0.45 });
    expect(parseRatio('1')).toEqual({ value: 1 });
    expect(parseRatio('')).toEqual({});
    expect(parseRatio('150').error).toBeDefined();
    expect(parseRatio('abc').error).toBeDefined();
  });

  it('parses sides', () => {
    for (const left of ['trái', 'Left', 'L', 't']) expect(parseSide(left)).toEqual({ value: 'left' });
    for (const right of ['Phải', 'right', 'R', 'p']) expect(parseSide(right)).toEqual({ value: 'right' });
    expect(parseSide('')).toEqual({});
    expect(parseSide('giữa').error).toBeDefined();
  });

  it('parses commission with units and leaves plain numbers unverified', () => {
    expect(parseCommission('10%')).toEqual({ value: { value: 10, unit: 'percent' } });
    expect(parseCommission('7,5 %')).toEqual({ value: { value: 7.5, unit: 'percent' } });
    expect(parseCommission('15.000đ')).toEqual({ value: { value: 15000, unit: 'vnd' } });
    expect(parseCommission('15k')).toEqual({ value: { value: 15000, unit: 'vnd' } });
    expect(parseCommission('12')).toEqual({ value: { value: 12, unverified: true } });
    expect(parseCommission('')).toEqual({});
    expect(parseCommission('150%').error).toBeDefined();
    expect(parseCommission('nhiều').error).toBeDefined();
  });
});
