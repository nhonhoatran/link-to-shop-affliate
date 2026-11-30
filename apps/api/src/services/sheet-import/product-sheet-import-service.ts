import {
  normalizeAffiliateUrlKey,
  normalizeProductCode,
  productCodeSchema,
  type ProductInput,
  type SheetImportResult,
  type SheetImportRowResult,
} from '@under30ss/shared';
import type { Revalidate } from '../../lib/app-context';
import { AppError } from '../../lib/app-error';
import { ProductModel, type ProductRecord } from '../../models/product-model';
import { toProductInput } from '../product-mapper';
import { collectProductPropagation, revalidateOutfits } from '../product-propagation-service';
import { createProduct, updateProduct } from '../product-service';
import { PRODUCT_ALIASES, PRODUCT_REQUIRED } from './sheet-aliases';
import type { OutfitPathRef } from '../revalidate-web-service';
import { buildResult, isUnreadable, unreadableMessages } from './sheet-import-result';
import { planProductRow } from './product-sheet-row';
import { extractLinkUrl } from './sheet-cell-parsers';
import { readSheetTable } from './sheet-table';

interface PendingWrite {
  result: SheetImportRowResult;
  candidate: ProductInput;
  existingId?: string;
}

const loadExisting = async (codes: string[], linkKeys: string[]) => {
  const [byCode, byLink] = await Promise.all([
    codes.length > 0 ? ProductModel.find({ code: { $in: codes } }).lean<ProductRecord[]>() : [],
    linkKeys.length > 0
      ? ProductModel.find({ affiliateUrlKey: { $in: linkKeys } }).select({ code: 1, affiliateUrlKey: 1 }).lean<ProductRecord[]>()
      : [],
  ]);
  return {
    byCode: new Map(byCode.map((record) => [record.code, record])),
    linkOwner: new Map(byLink.map((record) => [record.affiliateUrlKey ?? '', record.code])),
  };
};

/** Preview and apply share this pass; apply recomputes everything from the pasted text. */
export const importProductSheet = async (text: string | string[][], apply: boolean, revalidate: Revalidate): Promise<SheetImportResult> => {
  const table = readSheetTable(text, PRODUCT_ALIASES, PRODUCT_REQUIRED);
  if (isUnreadable(table)) return buildResult(table, [], { messages: unreadableMessages(table) });

  const codeOf = (cells: Parameters<typeof table.cell>[0]) => normalizeProductCode(table.cell(cells, 'code') ?? '');
  const codes = table.rows.map(codeOf).filter((code) => productCodeSchema.safeParse(code).success);
  // Keys from the parsed URL (=HYPERLINK cells unwrapped), the same value the row plan stores.
  const linkKeys = table.rows.map((row) => normalizeAffiliateUrlKey(extractLinkUrl(table.cell(row, 'affiliateUrl') ?? ''))).filter(Boolean);
  const { byCode, linkOwner } = await loadExisting([...new Set(codes)], [...new Set(linkKeys)]);

  const rows: SheetImportRowResult[] = [];
  const pending: PendingWrite[] = [];
  const seen = new Map<string, number>();
  const claimedLinks = new Map<string, string>();

  for (const row of table.rows) {
    const code = codeOf(row);
    const result: SheetImportRowResult = { row: row.row, key: code, action: 'error', changes: [], messages: [] };
    rows.push(result);
    if (!productCodeSchema.safeParse(code).success) {
      result.messages.push(code ? `Mã SP "${code}" không hợp lệ` : 'Thiếu mã SP');
      continue;
    }
    if (seen.has(code)) {
      result.messages.push(`Mã SP ${code} trùng với hàng ${seen.get(code)}`);
      continue;
    }
    seen.set(code, row.row);

    const existing = byCode.get(code);
    const plan = planProductRow(table, row, code, existing ? toProductInput(existing) : undefined);
    result.messages.push(...plan.errors);
    if (!plan.candidate) continue;

    const key = normalizeAffiliateUrlKey(plan.candidate.affiliateUrl);
    const owner = key ? (claimedLinks.get(key) ?? linkOwner.get(key)) : undefined;
    if (owner && owner !== code) {
      result.messages.push(`Link đã dùng cho mã ${owner}`);
      continue;
    }
    if (key) claimedLinks.set(key, code);

    result.messages.push(...plan.warnings);
    result.changes = plan.changes;
    result.action = !existing ? 'create' : plan.changes.length > 0 ? 'update' : 'unchanged';
    if (result.action !== 'unchanged') pending.push({ result, candidate: plan.candidate, existingId: existing && String(existing._id) });
  }

  if (!apply) return buildResult(table, rows);

  // Row updates stay one by one; the affected outfits are gathered and revalidated once at the end.
  const touched = new Set<string>();
  const published: OutfitPathRef[] = [];
  try {
    for (const write of pending) {
      try {
        const saved = write.existingId ? await updateProduct(write.existingId, write.candidate) : await createProduct(write.candidate);
        if (!saved) throw new AppError(404, 'NOT_FOUND', 'Sản phẩm vừa bị xoá');
        const outcome = await collectProductPropagation(saved);
        for (const id of outcome.outfitIds) touched.add(id);
        published.push(...outcome.published);
      } catch (error) {
        if (!(error instanceof AppError)) throw error;
        write.result.action = 'error';
        write.result.changes = [];
        write.result.messages.push(error.message);
      }
    }
  } finally {
    await revalidateOutfits(published, revalidate);
  }
  return buildResult(table, rows, { applied: true, propagatedOutfits: touched.size });
};
