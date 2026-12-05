import {
  DEFAULT_GOOGLE_SHEET_COLLECTION_OUTFIT_RANGE,
  DEFAULT_GOOGLE_SHEET_COLLECTION_RANGE,
  DEFAULT_GOOGLE_SHEET_MAPPING_RANGE,
  DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE,
  DEFAULT_GOOGLE_SHEET_PRODUCT_RANGE,
  resolveSheetSyncSettings,
  type SheetSyncSettingsInput,
} from '@under30ss/shared';
import { OutfitModel } from '../../src/models/outfit-model';
import { SheetImageFailureModel } from '../../src/models/sheet-image-failure-model';
import { ProductModel } from '../../src/models/product-model';
import { outfitSyncStep } from '../../src/services/sheet-sync/sheet-sync-outfit-step';
import { createUnpublishBudget, type UnpublishBudget } from '../../src/services/sheet-sync/sheet-unpublish-budget';
import type { SyncStepOutcome } from '../../src/services/sheet-sync/sheet-sync-steps';
import { REAL_SHEET_SAMPLE, SHEET_OUTFIT_PRODUCT_TAB, SHEET_OUTFIT_TAB, type SheetGrid } from '../fixtures/real-sheet-sample';
import { createFakeNetwork, type FakeNetwork, type FakeResponse } from './fake-https';
import { makePng, type TestApp } from './test-app';

export const DRIVE_A = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345';
export const DRIVE_B = '1ZyXwVuTsRqPoNmLkJiHgFeDcBa987654';
export const DRIVE_C = '1QqQqQqQqQqQqQqQqQqQqQqQqQqQqQqQq';

const PUBLIC_IP = '93.184.216.34';
const HOSTS = ['drive.google.com', 'p16-oec-va.ibyteimg.com', 'cdn.shop.test'];

export const driveRoute = (id: string): string => `drive.google.com/uc?export=download&id=${id}`;

export interface OutfitGrids {
  outfit: SheetGrid;
  outfitProduct: SheetGrid;
}

export const sampleGrids = (): OutfitGrids => ({
  outfit: SHEET_OUTFIT_TAB.map((row) => [...row]),
  outfitProduct: SHEET_OUTFIT_PRODUCT_TAB.map((row) => [...row]),
});

/** Sets cells of the outfit tab row for `#<number>`. Columns: 0 code, 1 title, 2 image, 3 page, 4 html, 5 status. */
export const setOutfitCells = (grids: OutfitGrids, code: string, cells: Record<number, string>): void => {
  const row = grids.outfit.find((candidate, index) => index > 0 && candidate[0] === code);
  if (!row) throw new Error(`no outfit row ${code}`);
  for (const [column, value] of Object.entries(cells)) row[Number(column)] = value;
};

export const seedProducts = async (): Promise<void> => {
  const products = REAL_SHEET_SAMPLE.product.slice(1, 5);
  await ProductModel.insertMany(
    products.map((row, index) => ({
      code: row[0],
      name: row[1],
      affiliateUrl: row[2],
      imageUrl: row[3]!.replace(/^=IMAGE\("|"\)$/g, ''),
      price: 100_000 + index,
    })),
  );
};

export const createOutfitKit = async (testApp: TestApp) => {
  const png = await makePng(400, 600);
  const imageResponse = { headers: { 'content-type': 'image/png' }, chunks: [png] };
  let network: FakeNetwork;
  const serve = (extra: Record<string, FakeResponse> = {}): void => {
    const routes: Record<string, FakeResponse> = {
      [driveRoute(DRIVE_A)]: imageResponse,
      [driveRoute(DRIVE_B)]: imageResponse,
      ...Object.fromEntries(['p01', 'p02', 'p03', 'p04'].map((name) => [`p16-oec-va.ibyteimg.com/${name}.jpg`, imageResponse])),
      ...extra,
    };
    network = createFakeNetwork(Object.fromEntries(HOSTS.map((host) => [host, [PUBLIC_IP]])), routes);
  };
  serve();

  const run = (
    grids: OutfitGrids,
    options: { apply?: boolean; settings?: SheetSyncSettingsInput; renew?: () => Promise<void>; unpublishBudget?: UnpublishBudget } = {},
  ): Promise<SyncStepOutcome> => {
    const settings = resolveSheetSyncSettings({ publishStatusWords: ['Đã đăng'], ...options.settings });
    return outfitSyncStep.run({
      ctx: { ...testApp.ctx, io: { request: network.request, lookup: network.lookup } },
      settings,
      unpublishBudget: options.unpublishBudget ?? createUnpublishBudget(settings.maxUnpublishPerRun),
      sheet: {
        config: null,
        productRange: DEFAULT_GOOGLE_SHEET_PRODUCT_RANGE,
        mappingRange: DEFAULT_GOOGLE_SHEET_MAPPING_RANGE,
        outfitRange: DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE,
        collectionRange: DEFAULT_GOOGLE_SHEET_COLLECTION_RANGE,
        collectionOutfitRange: DEFAULT_GOOGLE_SHEET_COLLECTION_OUTFIT_RANGE,
      },
      client: { readRange: async (range) => (range === DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE ? grids.outfit : grids.outfitProduct) },
      apply: options.apply ?? true,
      ...(options.renew ? { renew: options.renew } : {}),
    });
  };

  return {
    run,
    serve,
    /** Image network for a whole run (`runSheetSync`), same routes as `run`. */
    get io() {
      return { request: network.request, lookup: network.lookup };
    },
    /** "host/path" of every download since the last `serve`. */
    get downloads(): string[] {
      return network.connects;
    },
  };
};

export const resetOutfitData = async (): Promise<void> => {
  await Promise.all([OutfitModel.deleteMany({}), ProductModel.deleteMany({}), SheetImageFailureModel.deleteMany({})]);
};

export const outfitByNumber = (number: number) => OutfitModel.findOne({ number }).select('+searchText').lean();
