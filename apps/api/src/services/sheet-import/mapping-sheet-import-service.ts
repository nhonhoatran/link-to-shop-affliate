import {
  normalizeProductCode,
  outfitUpdateSchema,
  productCodeSchema,
  type ImageRef,
  type Outfit,
  type OutfitItem,
  type ProductInput,
  type SheetImportResult,
  type SheetImportRowResult,
} from '@under30ss/shared';
import type { AppContext } from '../../lib/app-context';
import { AppError, notFound } from '../../lib/app-error';
import { OutfitModel, type OutfitRecord } from '../../models/outfit-model';
import { ProductModel, type ProductRecord } from '../../models/product-model';
import { fetchRemoteImage } from '../remote-image-fetch-service';
import { storeImage } from '../media-service';
import { toOutfit } from '../outfit-mapper';
import { toProductInput } from '../product-mapper';
import { outfitRevalidationFor } from '../revalidate-web-service';
import { getUploadMaxMb } from '../settings-service';
import { MAPPING_ALIASES, MAPPING_REQUIRED } from './sheet-aliases';
import { writeOutfitItemsIfUnchanged } from './mapping-outfit-write';
import { buildNewItem, changedFields, parseMappingRow, patchItem, type MappingRowInput } from './mapping-sheet-row';
import { buildResult, isUnreadable, unreadableMessages } from './sheet-import-result';
import { readSheetTable } from './sheet-table';

const NO_ITEM_NO_IMAGE = 'Chưa có món và chưa có link ảnh shop — tải ảnh thẻ trước';
const WILL_FETCH = 'Sẽ lấy ảnh shop làm ảnh thẻ — kiểm tra đúng biến thể';
const FETCHED = 'Đã lấy ảnh shop làm ảnh thẻ — kiểm tra đúng biến thể';
// Stands in for the shop picture while the rules are checked, so a blocked import fetches nothing.
const PLACEHOLDER_IMAGE: ImageRef = { key: 'public/item/placeholder.webp', width: 1, height: 1 };
const BYTES_PER_MB = 1024 * 1024;

const parseOutfitCell = (cell: string): number | null => (/^#?\d+$/.test(cell) ? Number(cell.replace('#', '')) : null);

interface NewItemPlan {
  index: number;
  input: MappingRowInput;
  product: ProductInput;
  imageUrl: string;
  result: SheetImportRowResult;
}

const ruleMessages = (outfit: Outfit, items: OutfitItem[]): string[] => {
  const parsed = outfitUpdateSchema.safeParse(toUpdateBody(outfit, items));
  if (parsed.success) return [];
  return parsed.error.issues.map((issue) => {
    const index = issue.path[0] === 'items' ? Number(issue.path[1]) : -1;
    const label = index >= 0 ? `Món "${items[index]?.name ?? index + 1}"` : 'Outfit';
    return issue.path.at(-1) === 'anchor'
      ? `${label}: thiếu điểm neo (X/Y) — outfit đã đăng cần điểm neo cho mọi món hiển thị`
      : `${label}: ${issue.path.slice(index >= 0 ? 2 : 0).join('.') || 'dữ liệu'} không hợp lệ (${issue.message})`;
  });
};

/** The composed outfit, only used to run the update rules; the write itself persists just `items`. */
const toUpdateBody = (outfit: Outfit, items: OutfitItem[]) => ({
  slug: outfit.slug,
  ...(outfit.number !== undefined ? { number: outfit.number } : {}),
  title: outfit.title,
  ...(outfit.seoDescription ? { seoDescription: outfit.seoDescription } : {}),
  modelImage: outfit.modelImage,
  status: outfit.status,
  showArrows: outfit.showArrows,
  items,
});

const fetchShopImage = async (ctx: Pick<AppContext, 'env' | 'storage'>, url: string): Promise<ImageRef> => {
  const buffer = await fetchRemoteImage(url, {
    timeoutMs: ctx.env.REMOTE_IMAGE_FETCH_TIMEOUT_MS,
    maxBytes: (await getUploadMaxMb(ctx.env)) * BYTES_PER_MB,
  });
  return storeImage(ctx, 'item', buffer);
};

export const importMappingSheet = async (
  text: string | string[][],
  outfitNumber: number,
  apply: boolean,
  ctx: Pick<AppContext, 'env' | 'storage' | 'revalidate'>,
  options: { requireOutfitColumn?: boolean } = {},
): Promise<SheetImportResult> => {
  const record = await OutfitModel.findOne({ number: outfitNumber }).lean<OutfitRecord>();
  if (!record) throw notFound(`Không tìm thấy outfit #${outfitNumber}`);
  const outfit = toOutfit(record);
  const table = readSheetTable(text, MAPPING_ALIASES, options.requireOutfitColumn ? [...MAPPING_REQUIRED, 'outfitNumber'] : MAPPING_REQUIRED);
  if (isUnreadable(table)) return buildResult(table, [], { messages: unreadableMessages(table) });

  const codeOf = (row: Parameters<typeof table.cell>[0]) => normalizeProductCode(table.cell(row, 'productCode') ?? '');
  const codes = table.rows.map(codeOf).filter((code) => productCodeSchema.safeParse(code).success);
  const products = new Map<string, ProductInput>(
    (codes.length > 0 ? await ProductModel.find({ code: { $in: [...new Set(codes)] } }).lean<ProductRecord[]>() : []).map((p) => [p.code, toProductInput(p)]),
  );

  const items = outfit.items.map((item) => ({ ...item }));
  const seen = new Set<string>();
  const mapped = new Set<string>();
  const rows: SheetImportRowResult[] = [];
  const fetches: NewItemPlan[] = [];
  const changedItems = new Set<number>();

  for (const row of table.rows) {
    const code = codeOf(row);
    const result: SheetImportRowResult = { row: row.row, key: code, action: 'error', changes: [], messages: [] };
    rows.push(result);
    const outfitCell = table.cell(row, 'outfitNumber');
    if (outfitCell !== undefined && parseOutfitCell(outfitCell) !== outfitNumber) {
      result.action = 'skip';
      result.messages.push(outfitCell ? `Thuộc outfit ${outfitCell}, không phải ${outfitNumber}` : 'Thiếu mã outfit');
      continue;
    }
    if (!productCodeSchema.safeParse(code).success) {
      result.messages.push(code ? `Mã SP "${code}" không hợp lệ` : 'Thiếu mã SP');
      continue;
    }
    mapped.add(code);
    if (seen.has(code)) {
      result.messages.push(`Mã SP ${code} xuất hiện nhiều lần trong outfit`);
      continue;
    }
    seen.add(code);
    const parsed = parseMappingRow(table, row, code);
    result.messages.push(...parsed.errors);
    if (parsed.errors.length > 0) continue;

    const product = products.get(code);
    const index = items.findIndex((item) => item.productCode === code);
    if (index >= 0) {
      const next = patchItem(items[index]!, parsed.input, product);
      result.changes = changedFields(items[index]!, next);
      items[index] = next;
      if (result.changes.length > 0) changedItems.add(index);
      result.action = result.changes.length > 0 ? 'update' : 'unchanged';
    } else if (product?.imageUrl) {
      const item = buildNewItem(parsed.input, product, PLACEHOLDER_IMAGE, items);
      items.push(item);
      changedItems.add(items.length - 1);
      result.action = 'create';
      result.changes = ['name', 'side', 'order', 'image'];
      result.messages.push(WILL_FETCH);
      fetches.push({ index: items.length - 1, input: parsed.input, product, imageUrl: product.imageUrl, result });
    } else {
      result.messages.push(NO_ITEM_NO_IMAGE);
      continue;
    }
    result.messages.push(...parsed.warnings);
  }

  const messages = outfit.items
    .filter((item) => item.productCode && !mapped.has(item.productCode))
    .map((item) => `Món "${item.name}" (${item.productCode}) có trong outfit nhưng không có trong sheet — giữ nguyên`);
  const blocking = ruleMessages(outfit, items);
  if (blocking.length > 0 || !apply) return buildResult(table, rows, { messages: [...blocking, ...messages] });

  const dropped = new Set<number>();
  for (const plan of fetches) {
    try {
      items[plan.index] = buildNewItem(plan.input, plan.product, await fetchShopImage(ctx, plan.imageUrl), items.filter((_, at) => at !== plan.index));
      plan.result.messages = plan.result.messages.map((message) => (message === WILL_FETCH ? FETCHED : message));
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      const reason = error.fields?.url ?? error.message;
      plan.result.action = 'error';
      plan.result.changes = [];
      plan.result.messages = [`Không lấy được ảnh shop: ${reason}`];
      dropped.add(plan.index);
    }
  }
  const finalItems = items.filter((_, at) => !dropped.has(at));
  if ([...changedItems].some((at) => !dropped.has(at))) {
    const saved = await writeOutfitItemsIfUnchanged(outfit, finalItems);
    if (saved.status === 'published') await ctx.revalidate(outfitRevalidationFor({ slug: saved.slug, number: saved.number }));
  }
  return buildResult(table, rows, { applied: true, messages });
};
