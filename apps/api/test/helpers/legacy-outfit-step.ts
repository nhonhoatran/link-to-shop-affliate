import { normalizeProductCode, type SyncRunIssueDto } from '@under30ss/shared';
import { badRequest } from '../../src/lib/app-error';
import { MAPPING_ALIASES, MAPPING_REQUIRED, OUTFIT_ALIASES, OUTFIT_REQUIRED } from '../../src/services/sheet-import/sheet-aliases';
import { readSheetTable } from '../../src/services/sheet-import/sheet-table';
import { applyOutfitPlans } from '../../src/services/sheet-sync/sheet-outfit-apply';
import { parseItemTab } from '../../src/services/sheet-sync/sheet-outfit-item-rows';
import { mergeIssues } from '../../src/services/sheet-sync/sheet-outfit-issues';
import { assertReadable, findExisting, loadOutfits, loadProducts } from '../../src/services/sheet-sync/sheet-outfit-load';
import { planOutfit } from '../../src/services/sheet-sync/sheet-outfit-plan';
import { crossRowIssues } from '../../src/services/sheet-sync/sheet-outfit-rules';
import { parseOutfitTab } from '../../src/services/sheet-sync/sheet-outfit-rows';
import { sheetKeyOf } from '../../src/services/sheet-sync/sheet-outfit-write';
import type { SyncStep } from '../../src/services/sheet-sync/sheet-sync-steps';

/** Tabs "1. outfit" and "2. outfit_product" together: items cannot be judged without the outfit rows. */
export const outfitSyncStep: SyncStep = {
  tab: 'outfit',
  async run(env) {
    const { sheet, client, settings } = env;
    const outfitTable = readSheetTable(await client.readRange(sheet.outfitRange), OUTFIT_ALIASES, OUTFIT_REQUIRED);
    assertReadable(outfitTable, sheet.outfitRange);
    // A whole blank Trạng thái column is a broken tab, not "unpublish everything".
    if (outfitTable.rows.length > 0 && outfitTable.rows.every((row) => !(outfitTable.cell(row, 'status') ?? '').trim())) {
      throw badRequest(`Tab "${sheet.outfitRange}" không đọc được: cột Trạng thái trống ở mọi dòng — không đồng bộ để tránh gỡ đăng hàng loạt`);
    }
    const itemTable = readSheetTable(await client.readRange(sheet.mappingRange), MAPPING_ALIASES, [...MAPPING_REQUIRED, 'outfitNumber']);
    assertReadable(itemTable, sheet.mappingRange);

    const outfits = parseOutfitTab(outfitTable, settings.publishStatusWords);
    const codes = itemTable.rows.map((row) => normalizeProductCode(itemTable.cell(row, 'productCode') ?? '')).filter(Boolean);
    const items = parseItemTab(itemTable, outfits.presentNumbers, new Set(outfits.rows.map((row) => row.number)), await loadProducts(codes));
    const existing = await loadOutfits(outfits.rows.map((row) => row.number));

    const plans = outfits.rows.map((row) =>
      planOutfit({
        row,
        existing: findExisting(existing, row.number),
        items: items.byOutfit.get(row.number) ?? [],
        listedCodes: items.listedCodes.get(row.number) ?? new Set(),
        // An item tab without a single usable row more likely means a broken tab than "remove every item".
        canRemoveItems: items.validRows > 0,
      }),
    );
    const presentKeys = new Set([...outfits.presentNumbers].map(sheetKeyOf));
    // The same guard for outfits: a tab with no usable row must not be read as "every outfit was deleted".
    const missing = outfits.rows.length > 0 ? [...existing.owned].filter(([key]) => !presentKeys.has(key)).map(([, record]) => record) : [];

    const applied = await applyOutfitPlans({ env, plans, missing, missingMayUnpublish: outfits.unreadableRows === 0, now: new Date() });
    const issues: SyncRunIssueDto[] = mergeIssues([
      ...outfits.issues,
      ...items.issues,
      ...plans.flatMap((plan) => plan.issues),
      ...crossRowIssues(outfits.rows, items.byOutfit, items.rowCount),
      ...applied.issues,
    ]);
    const { create, update, unchanged, skip, error } = applied.counts;
    return {
      counts: { read: outfitTable.rows.length, create, update, unchanged, skip, error: error + outfits.errorRows + items.errorRows },
      issues,
      statusValues: outfits.statusValues,
      images: applied.images,
    };
  },
};
