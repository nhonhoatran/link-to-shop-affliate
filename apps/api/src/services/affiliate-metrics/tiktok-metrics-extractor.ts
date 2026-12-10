import { extractLinkUrl } from '../sheet-import/sheet-cell-parsers';
import type { ExternalIo } from '../../lib/external-io';
import { GuardedHttpError, guardedGet, readBodyCapped } from '../guarded-https';
import type { ProductMetrics, SkuMetrics } from './affiliate-metrics-types';

const MAX_BODY_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 15_000;
const USER_AGENT = 'Under30ssAffiliateMetrics/1.0';

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const integer = (value: unknown): number | null => {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value >= 0 ? value : null;
  if (typeof value !== 'string' || !/^\d+$/.test(value.trim())) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
};
const isTikTokUrl = (url: URL): boolean => url.protocol === 'https:' && !url.username && !url.password && !url.port && /(?:^|\.)tiktok\.com$/i.test(url.hostname);
const productIdFromUrl = (url: URL): string | null => /\/product\/(\d+)\/?$/.exec(url.pathname)?.[1] ?? null;
const identifier = (value: unknown): string | null => typeof value === 'string' && value.trim() ? value.trim() : null;

interface ProductInfo {
  productId: string;
  title: string;
  sold: number;
  price: Record<string, unknown>;
  skus: unknown[];
  saleProps: unknown[];
}

const findProductInfo = (value: unknown, productId: string, seen = new Set<unknown>(), depth = 0): ProductInfo | null => {
  if (!value || typeof value !== 'object' || seen.has(value) || depth > 80) return null;
  seen.add(value);
  if (isRecord(value) && isRecord(value.product_info)) {
    const product = value.product_info;
    const candidateId = identifier(product.product_id);
    const sold = integer(product.sold_count);
    const price = isRecord(product.price) ? product.price : null;
    const skus = Array.isArray(product.skus) ? product.skus : null;
    const saleProps = Array.isArray(product.sale_props) ? product.sale_props : null;
    if (product.status === 1 && candidateId === productId && sold !== null && price && skus && skus.length > 0 && saleProps) {
      return { productId, title: typeof product.title === 'string' ? product.title : '', sold, price, skus, saleProps };
    }
  }
  for (const child of Object.values(value)) {
    const result = findProductInfo(child, productId, seen, depth + 1);
    if (result) return result;
  }
  return null;
};

const jsonScripts = (html: string): unknown[] => {
  const values: unknown[] = [];
  for (const match of html.matchAll(/<script\b[^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      values.push(JSON.parse(match[1]!));
    } catch {
      // Other application/json scripts are allowed; only a valid product payload is useful.
    }
  }
  return values;
};

interface SaleProperty { id: string; name: string; values: Map<string, string> }

const saleProperties = (rawProps: unknown[]): SaleProperty[] | null => {
  const result: SaleProperty[] = [];
  for (const raw of rawProps) {
    if (!isRecord(raw) || !Array.isArray(raw.sale_prop_values) || raw.sale_prop_values.length === 0) return null;
    const id = identifier(raw.prop_id);
    const name = identifier(raw.prop_name);
    if (!id || !name || result.some((prop) => prop.id === id)) return null;
    const values = new Map<string, string>();
    for (const rawValue of raw.sale_prop_values) {
      if (!isRecord(rawValue)) return null;
      const valueId = identifier(rawValue.prop_value_id);
      const label = identifier(rawValue.prop_value);
      if (!valueId || !label || values.has(valueId)) return null;
      values.set(valueId, label);
    }
    result.push({ id, name, values });
  }
  return result;
};

const completeSkuList = (product: ProductInfo): SkuMetrics[] | null => {
  const properties = saleProperties(product.saleProps);
  if (!properties) return null;
  const expected = properties.reduce((count, prop) => count * prop.values.size, 1);
  if (!Number.isSafeInteger(expected) || expected > 100_000) return null;
  const unique = new Map<string, SkuMetrics>();
  const combinations = new Map<string, string>();
  for (const raw of product.skus) {
    if (!isRecord(raw) || typeof raw.sku_id !== 'string' || !raw.sku_id || !Array.isArray(raw.sku_sale_props) || raw.sku_sale_props.length !== properties.length) return null;
    const stock = integer(raw.stock);
    const priceRecord = isRecord(raw.price) ? raw.price : null;
    const price = integer(priceRecord?.sale_price_decimal);
    if (stock === null || price === null || price === 0 || priceRecord?.currency_name !== 'VND') return null;
    const selected = new Map<string, string>();
    for (const rawProp of raw.sku_sale_props) {
      if (!isRecord(rawProp)) return null;
      const propId = identifier(rawProp.prop_id);
      const valueId = identifier(rawProp.prop_value_id);
      const domain = properties.find((prop) => prop.id === propId);
      if (!propId || !valueId || !domain?.values.has(valueId) || selected.has(propId)) return null;
      selected.set(propId, valueId);
    }
    const combination = JSON.stringify(properties.map((prop) => [prop.id, selected.get(prop.id)]));
    const existingId = combinations.get(combination);
    if (existingId && existingId !== raw.sku_id) return null;
    combinations.set(combination, raw.sku_id);
    const attributes = properties.map((prop) => `${prop.name}: ${prop.values.get(selected.get(prop.id)!)!}`);
    const candidate: SkuMetrics = { id: raw.sku_id, attributes, stock, price };
    const previous = unique.get(candidate.id);
    if (previous && (previous.stock !== candidate.stock || previous.price !== candidate.price || previous.attributes.join('|') !== candidate.attributes.join('|'))) return null;
    unique.set(candidate.id, candidate);
  }
  if (expected !== unique.size || expected !== combinations.size) return null;
  const totalStock = [...unique.values()].reduce((sum, sku) => sum + (sku.stock ?? 0), 0);
  if (!Number.isSafeInteger(totalStock)) return null;
  return [...unique.values()];
};

export const parseTikTokProductHtml = (html: string, finalUrl: string): ProductMetrics => {
  const parsedUrl = new URL(finalUrl);
  if (!isTikTokUrl(parsedUrl)) throw new Error('URL cuối phải là trang TikTok HTTPS');
  const productId = productIdFromUrl(parsedUrl);
  if (!productId) throw new Error('Không xác định được mã sản phẩm TikTok từ URL cuối');
  const product = jsonScripts(html).map((value) => findProductInfo(value, productId)).find(Boolean);
  if (!product) throw new Error('Trang TikTok không có dữ liệu sản phẩm hợp lệ');
  const skus = completeSkuList(product);
  if (!skus) throw new Error('Danh sách SKU TikTok thiếu, trùng hoặc không đầy đủ');
  const prices = skus.map((sku) => sku.price).filter((value): value is number => value !== null);
  const price = Math.min(...prices);
  return {
    productId,
    sourceUrl: parsedUrl.href,
    title: product.title,
    price,
    priceMax: Math.max(...prices),
    sold: product.sold,
    stock: skus.reduce((sum, sku) => sum + (sku.stock ?? 0), 0),
    skus,
    warnings: prices.length > 1 && price !== Math.max(...prices) ? ['Giá ghi vào Sheet là giá thấp nhất trong các SKU; giá cao nhất được giữ trong báo cáo.'] : [],
  };
};

export const fetchTikTokMetrics = async (rawUrl: string, io: ExternalIo = {}): Promise<ProductMetrics> => {
  const url = extractLinkUrl(rawUrl);
  if (!isTikTokUrl(new URL(url))) throw new Error('Link affiliate phải là TikTok HTTPS');
  return guardedGet(
    url,
    { timeoutMs: TIMEOUT_MS, maxRedirects: MAX_REDIRECTS, headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' }, lookup: io.lookup, request: io.request },
    async (response, finalUrl) => {
      if (!isTikTokUrl(finalUrl)) throw new Error('Link affiliate chuyển sang nguồn ngoài TikTok');
      const body = await readBodyCapped(response, MAX_BODY_BYTES);
      if ((response.statusCode ?? 0) < 200 || (response.statusCode ?? 0) >= 300) throw new Error(`TikTok trả HTTP ${response.statusCode ?? 0}`);
      return parseTikTokProductHtml(body.toString('utf8'), finalUrl.href);
    },
  ).catch((error) => {
    if (error instanceof GuardedHttpError) throw new Error(`Không đọc được link affiliate (${error.reason})`);
    throw error;
  });
};
