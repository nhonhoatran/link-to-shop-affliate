import { describe, expect, it } from 'vitest';
import { fetchTikTokMetrics, parseTikTokProductHtml } from '../src/services/affiliate-metrics/tiktok-metrics-extractor';
import { createFakeNetwork } from './helpers/fake-https';

const htmlFor = (product: Record<string, unknown>): string =>
  `<script type="application/json" id="__MODERN_ROUTER_DATA__">${JSON.stringify({ page_config: { components_map: { '5': { component_data: { biz_code: 0, product_info: product } } } } })}</script>`;

const properties = (size: string, color: string) => [
  { prop_id: '100007', prop_name: 'Kích cỡ', prop_value_id: size, prop_value: size.toUpperCase() },
  { prop_id: 'color', prop_name: 'Color', prop_value_id: color, prop_value: color === 'black' ? 'Black' : 'White' },
];

const validProduct = (): Record<string, unknown> => ({
  product_id: '123',
  status: 1,
  title: 'Áo kiểm thử',
  sold_count: 17,
  price: { min_sku_price: '100000', currency: 'VND' },
  sale_props: [
    { prop_id: '100007', prop_name: 'Kích cỡ', sale_prop_values: [{ prop_value_id: 's', prop_value: 'S' }, { prop_value_id: 'm', prop_value: 'M' }] },
    { prop_id: 'color', prop_name: 'Color', sale_prop_values: [{ prop_value_id: 'black', prop_value: 'Black' }, { prop_value_id: 'white', prop_value: 'White' }] },
  ],
  skus: [
    { sku_id: '1', stock: 1, status: 0, price: { sale_price_decimal: '100000', currency_name: 'VND' }, sku_sale_props: properties('s', 'black') },
    { sku_id: '2', stock: 2, status: 0, price: { sale_price_decimal: '110000', currency_name: 'VND' }, sku_sale_props: properties('s', 'white') },
    { sku_id: '3', stock: 3, status: 0, price: { sale_price_decimal: '120000', currency_name: 'VND' }, sku_sale_props: properties('m', 'black') },
    { sku_id: '4', stock: 0, status: 0, price: { sale_price_decimal: '130000', currency_name: 'VND' }, sku_sale_props: properties('m', 'white') },
  ],
});

describe('TikTok affiliate metrics parser', () => {
  it('returns minimum VND price, sold count, and the sum of complete SKU stock', () => {
    const metrics = parseTikTokProductHtml(htmlFor(validProduct()), 'https://www.tiktok.com/view/product/123');
    expect(metrics).toMatchObject({ productId: '123', price: 100000, priceMax: 130000, sold: 17, stock: 6 });
    expect(metrics.skus[0]!.attributes).toEqual(expect.arrayContaining(['Color: Black', 'Kích cỡ: S']));
    expect(metrics.skus[0]!.attributes).toHaveLength(2);
  });

  it('rejects product payloads for another URL product id', () => {
    expect(() => parseTikTokProductHtml(htmlFor(validProduct()), 'https://www.tiktok.com/view/product/999')).toThrow(/không có dữ liệu/i);
  });

  it('rejects an incomplete SKU cartesian product', () => {
    const product = validProduct();
    product.skus = (product.skus as unknown[]).slice(0, 3);
    expect(() => parseTikTokProductHtml(htmlFor(product), 'https://www.tiktok.com/view/product/123')).toThrow(/SKU/i);
  });

  it('rejects same-count SKU lists that repeat a size/color combination and omit another', () => {
    const product = validProduct();
    const skus = product.skus as Array<Record<string, unknown>>;
    skus[2]!.sku_sale_props = structuredClone(skus[0]!.sku_sale_props);
    expect(() => parseTikTokProductHtml(htmlFor(product), 'https://www.tiktok.com/view/product/123')).toThrow(/SKU/i);
  });

  it.each([
    { attributes: [] },
    { attributes: [properties('s', 'black')[0]!] },
    { attributes: [properties('s', 'black')[0]!, properties('s', 'black')[0]!] },
    { attributes: [...properties('s', 'black').slice(0, 1), { prop_id: 'color', prop_value_id: 'red', prop_name: 'Color', prop_value: 'Red' }] },
  ])('rejects SKU attributes that cannot be bound to the complete advertised variants: %j', ({ attributes }) => {
    const product = validProduct();
    (product.skus as Array<Record<string, unknown>>)[0]!.sku_sale_props = attributes;
    expect(() => parseTikTokProductHtml(htmlFor(product), 'https://www.tiktok.com/view/product/123')).toThrow(/SKU/i);
  });

  it('rejects an unsuccessful product status even with a valid-looking SKU list', () => {
    const product = validProduct();
    product.status = 0;
    expect(() => parseTikTokProductHtml(htmlFor(product), 'https://www.tiktok.com/view/product/123')).toThrow();
  });

  it('rejects non-VND and conflicting duplicate SKU records', () => {
    const nonVnd = validProduct();
    (nonVnd.skus as Array<Record<string, unknown>>)[0]!.price = { sale_price_decimal: '100000', currency_name: 'USD' };
    expect(() => parseTikTokProductHtml(htmlFor(nonVnd), 'https://www.tiktok.com/view/product/123')).toThrow(/SKU/i);
    const duplicate = validProduct();
    duplicate.skus = [...(duplicate.skus as unknown[]), { ...(duplicate.skus as Array<Record<string, unknown>>)[0], stock: 99 }];
    expect(() => parseTikTokProductHtml(htmlFor(duplicate), 'https://www.tiktok.com/view/product/123')).toThrow(/SKU/i);
  });

  it('deduplicates identical SKU ids without double-counting their stock', () => {
    const product = validProduct();
    product.skus = [...(product.skus as unknown[]), structuredClone((product.skus as unknown[])[0])];
    const parsed = parseTikTokProductHtml(htmlFor(product), 'https://www.tiktok.com/view/product/123');
    expect(parsed.stock).toBe(6);
    expect(parsed.skus).toHaveLength(4);
  });

  it('retains exact zero sold and stock counts', () => {
    const product = validProduct();
    product.sold_count = 0;
    product.skus = (product.skus as Array<Record<string, unknown>>).map((sku) => ({ ...sku, stock: '0' }));
    expect(parseTikTokProductHtml(htmlFor(product), 'https://www.tiktok.com/view/product/123')).toMatchObject({ sold: 0, stock: 0 });
  });

  it.each([undefined, null, -1, '1.2K', '1,000', Number.MAX_SAFE_INTEGER + 1])('rejects an inexact or invalid sold count: %s', (sold) => {
    const product = validProduct();
    product.sold_count = sold;
    expect(() => parseTikTokProductHtml(htmlFor(product), 'https://www.tiktok.com/view/product/123')).toThrow();
  });

  it.each([undefined, null, -1, 0.5, '1.2K', Number.MAX_SAFE_INTEGER + 1])('rejects an unknown or invalid SKU stock: %s', (stock) => {
    const product = validProduct();
    (product.skus as Array<Record<string, unknown>>)[0]!.stock = stock;
    expect(() => parseTikTokProductHtml(htmlFor(product), 'https://www.tiktok.com/view/product/123')).toThrow();
  });

  it('rejects a sum of individually valid stocks that exceeds the safe integer range', () => {
    const product = validProduct();
    (product.skus as Array<Record<string, unknown>>)[0]!.stock = Number.MAX_SAFE_INTEGER;
    expect(() => parseTikTokProductHtml(htmlFor(product), 'https://www.tiktok.com/view/product/123')).toThrow();
  });

  it('refuses product JSON served by an unrelated final URL host', () => {
    expect(() => parseTikTokProductHtml(htmlFor(validProduct()), 'https://unrelated.example/view/product/123')).toThrow();
  });
});

describe('TikTok affiliate HTTPS extraction', () => {
  const DNS = { 'vt.tiktok.com': ['93.184.216.34'], 'www.tiktok.com': ['93.184.216.34'], 'internal.test': ['127.0.0.1'] };

  it('follows a short affiliate link and binds extraction to the final product URL', async () => {
    const network = createFakeNetwork(DNS, {
      'vt.tiktok.com/short': { status: 302, headers: { location: 'https://www.tiktok.com/view/product/123' } },
      'www.tiktok.com/view/product/123': { chunks: [Buffer.from(htmlFor(validProduct()))] },
    });
    const result = await fetchTikTokMetrics('https://vt.tiktok.com/short', network);
    expect(result).toMatchObject({ productId: '123', sourceUrl: 'https://www.tiktok.com/view/product/123', stock: 6 });
    expect(network.connects).toHaveLength(2);
  });

  it('rejects an unsuccessful HTTP response even when its body resembles a product page', async () => {
    const network = createFakeNetwork(DNS, {
      'www.tiktok.com/view/product/123': { status: 403, chunks: [Buffer.from(htmlFor(validProduct()))] },
    });
    await expect(fetchTikTokMetrics('https://www.tiktok.com/view/product/123', network)).rejects.toThrow(/403/);
  });

  it('blocks an affiliate redirect to a private address', async () => {
    const network = createFakeNetwork(DNS, {
      'vt.tiktok.com/short': { status: 302, headers: { location: 'https://internal.test/view/product/123' } },
      'internal.test/view/product/123': { chunks: [Buffer.from(htmlFor(validProduct()))] },
    });
    await expect(fetchTikTokMetrics('https://vt.tiktok.com/short', network)).rejects.toThrow();
    expect(network.connects).toEqual(['vt.tiktok.com/short']);
  });
});
