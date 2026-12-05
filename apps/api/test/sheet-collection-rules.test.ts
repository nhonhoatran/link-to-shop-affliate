import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { COLLECTION_ALIASES, COLLECTION_OUTFIT_ALIASES, COLLECTION_OUTFIT_REQUIRED, COLLECTION_REQUIRED } from '../src/services/sheet-import/sheet-aliases';
import { readSheetTable } from '../src/services/sheet-import/sheet-table';
import { parseCollectionTab, parseMembershipTab } from '../src/services/sheet-sync/sheet-collection-rows';
import { memberDelta, pathSlug, pickCover, resolveCover, slugBaseFor, wantedSlug, type MemberOutfit } from '../src/services/sheet-sync/sheet-collection-rules';
import { PLACEHOLDER_MODEL_IMAGE } from '../src/services/sheet-sync/sheet-outfit-plan';
import type { OutfitRecord } from '../src/models/outfit-model';
import { SHEET_COLLECTION_OUTFIT_TAB, SHEET_COLLECTION_TAB } from './fixtures/real-sheet-sample';

const WORDS = ['Đã đăng'];
const header = SHEET_COLLECTION_TAB[0]!;
const memberHeader = SHEET_COLLECTION_OUTFIT_TAB[0]!;

const collectionTab = (...rows: string[][]) => parseCollectionTab(readSheetTable([header, ...rows], COLLECTION_ALIASES, COLLECTION_REQUIRED), WORDS);
const memberTab = (rows: string[][], codes = ['C01'], existing = [14, 15, 16]) =>
  parseMembershipTab(readSheetTable([memberHeader, ...rows], COLLECTION_OUTFIT_ALIASES, COLLECTION_OUTFIT_REQUIRED), {
    collectionCodes: new Set(codes),
    outfitExists: (number) => existing.includes(number),
  });

const outfit = (key: string, imageKey: string, collectionIds: Types.ObjectId[] = []): MemberOutfit => {
  const id = new Types.ObjectId();
  return {
    id,
    record: { _id: id, status: 'published', collectionIds, modelImage: { key: imageKey, width: 10, height: 20 }, sheetSource: { key } } as unknown as OutfitRecord,
  };
};

describe('collection tab rows', () => {
  it('reads the real sample row and maps the status word', () => {
    const parsed = collectionTab(SHEET_COLLECTION_TAB[1]!);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]).toMatchObject({ code: 'C01', name: 'Mùa đông', pagePath: 'under30ss.vn/mua-dong', wantsPublished: false, countCell: '2' });
    expect(parsed.statusValues).toEqual([{ tab: 'collection', value: 'Đang làm', count: 1, published: false }]);
  });

  it('rejects bad and duplicate codes, but a dropped duplicate still counts as present', () => {
    const parsed = collectionTab(['c01', 'A', '', '', 'Đã đăng', '', ''], ['C01', 'B', '', '', '', '', ''], ['', 'No code', '', '', '', '', ''], ['C 2', 'Bad', '', '', '', '', '']);
    expect(parsed.rows).toHaveLength(0);
    expect([...parsed.presentCodes]).toEqual(['C01']);
    expect(parsed.unreadableRows).toBe(2);
    expect(parsed.issues.map((issue) => issue.message)).toEqual(expect.arrayContaining([expect.stringContaining('trùng'), 'Thiếu mã collection']));
  });
});

describe('membership tab rows', () => {
  it('sorts by order, falling back to the Sheet row; a bad order goes last with a warning', () => {
    const parsed = memberTab([['C01', '#16', '2'], ['C01', '#14', '1'], ['C01', '#15', 'x']]);
    expect(parsed.byCollection.get('C01')!.map((member) => member.outfitNumber)).toEqual([14, 16, 15]);
    expect(parsed.issues).toHaveLength(1);
    expect(parsed.issues[0]!.severity).toBe('warning');
    expect(parsed.errorRows).toBe(0);
  });

  it('counts every row of a collection for the "Số outfit" check, usable or not', () => {
    const parsed = memberTab([['C01', '#14', '1'], ['C01', '#99', '2'], ['C01', '', '3'], ['??', '#14', '1']]);
    expect(parsed.rowsPerCode.get('C01')).toBe(3);
    expect(parsed.validRows).toBe(1);
  });

  it('flags unknown collection, unknown outfit and a repeated pair; unreadable codes are counted apart', () => {
    const parsed = memberTab([['C09', '#14', '1'], ['C01', '#99', '1'], ['C01', '#14', '1'], ['C01', '#14', '2'], ['C01', 'abc', '3'], ['', '#14', '1']]);
    expect(parsed.validRows).toBe(1);
    expect(parsed.errorRows).toBe(5);
    expect(parsed.unreadableRows).toBe(2);
  });
});

describe('slug, cover and membership rules', () => {
  it('slugifies the page path, so case and accents do not matter', () => {
    expect(wantedSlug('https://under30ss.vn/Mùa-Đông')).toBe('mua-dong');
    expect(slugBaseFor({ pagePath: 'under30ss.vn/Mùa Đông', name: 'Khác', code: 'C01' })).toBe('mua-dong');
  });

  it('derives the slug from the page path, else the name, else the code', () => {
    expect(pathSlug('under30ss.vn/mua-dong')).toBe('mua-dong');
    expect(pathSlug('https://under30ss.vn/Mua-Dong/?x=1')).toBe('mua-dong');
    expect(pathSlug('under30ss.vn')).toBe('');
    expect(slugBaseFor({ pagePath: 'under30ss.vn/mua-dong', name: 'Khác', code: 'C01' })).toBe('mua-dong');
    expect(slugBaseFor({ pagePath: '', name: 'Mùa đông 2026', code: 'C01' })).toBe('mua-dong-2026');
    expect(slugBaseFor({ pagePath: 'x.vn/slugs', name: '!!!', code: 'C07' })).toBe('collection-c07');
  });

  it('picks the first outfit with a real model image', () => {
    const first = outfit('sheet:outfit:14', PLACEHOLDER_MODEL_IMAGE.key);
    const second = outfit('sheet:outfit:16', 'public/model/b.webp');
    expect(pickCover([first, second])).toEqual({ outfitKey: 'sheet:outfit:16', image: { key: 'public/model/b.webp', width: 10, height: 20 } });
    expect(pickCover([first])).toBeUndefined();
  });

  it('replaces only a cover the sync wrote itself', () => {
    const picked = { outfitKey: 'sheet:outfit:16', image: { key: 'new', width: 1, height: 1 } };
    const own = { outfitKey: 'sheet:outfit:14', imageKey: 'old' };
    expect(resolveCover({ key: 'old', width: 1, height: 1 }, own, picked).image?.key).toBe('new');
    expect(resolveCover({ key: 'hand', width: 1, height: 1 }, own, picked)).toMatchObject({ image: { key: 'hand' }, synced: own });
    expect(resolveCover(undefined, undefined, picked).image?.key).toBe('new');
    expect(resolveCover({ key: 'old', width: 1, height: 1 }, own, undefined).image?.key).toBe('old');
  });

  it('adds missing members, removes only what the sync attached before, skips outfits at the limit', () => {
    const collectionId = new Types.ObjectId();
    const attached = outfit('sheet:outfit:14', 'a', [collectionId]);
    const fresh = outfit('sheet:outfit:16', 'b');
    const full = outfit('sheet:outfit:17', 'c', Array.from({ length: 24 }, () => new Types.ObjectId()));
    const dropped = new Types.ObjectId();
    const delta = memberDelta([attached, fresh, full], [attached.id, dropped], collectionId, true);
    expect(delta.toAdd).toEqual([fresh]);
    expect(delta.toRemove).toEqual([dropped]);
    expect(delta.full).toEqual([full]);
    expect(delta.members).toEqual([attached, fresh]);
    expect(memberDelta([attached], [attached.id, dropped], collectionId, false).toRemove).toEqual([]);
    const nearlyFull = outfit('sheet:outfit:18', 'd', Array.from({ length: 23 }, () => new Types.ObjectId()));
    const pending = new Map<string, number>();
    expect(memberDelta([nearlyFull], [], new Types.ObjectId(), true, pending).toAdd).toEqual([nearlyFull]);
    expect(memberDelta([nearlyFull], [], new Types.ObjectId(), true, pending).full).toEqual([nearlyFull]);
  });
});
