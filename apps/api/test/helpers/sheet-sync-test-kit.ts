import type { SheetSyncSettingsInput } from '@under30ss/shared';
import { SettingsModel } from '../../src/models/settings-model';

const SITE = { siteName: 'Under30ss', seoTitle: 'Under30ss', seoDescription: '' };

export const PRODUCT_HEADER = ['Mã SP', 'Tên', 'Link affiliate', 'Ảnh', 'Giá'];
export const GOOD_ROW = ['P1', 'Áo blazer', 'https://shop.example.com/p1', 'https://img.example.com/p1.jpg', '289.000đ'];
/** Duplicate code of GOOD_ROW: reported as an error row. */
export const BAD_ROW = ['P1', 'Áo trùng', 'https://shop.example.com/p1b', '', '100.000đ'];

export const storeSettings = async (sheetSync: SheetSyncSettingsInput | null, configured = true): Promise<void> => {
  await SettingsModel.deleteMany({});
  await SettingsModel.create({
    singleton: 'site',
    ...SITE,
    ...(sheetSync ? { sheetSync } : {}),
    ...(configured ? { googleSheet: { spreadsheetId: 'sheet-id-123', apiKey: 'AIza-test-key' } } : {}),
  });
};

export interface FakeGoogle {
  fn: typeof fetch;
  calls: number;
  /** Status answered for every request. */
  status: number;
  grid: string[][];
}

/** Answers both Sheets reads with the same grid (no formulas needed for these tests). */
export const createFakeGoogle = (grid: string[][]): FakeGoogle => {
  const state: FakeGoogle = {
    calls: 0,
    status: 200,
    grid,
    fn: (async () => {
      state.calls += 1;
      const body = state.status === 200 ? { values: state.grid } : { error: { message: 'nope' } };
      return new Response(JSON.stringify(body), { status: state.status, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch,
  };
  return state;
};
