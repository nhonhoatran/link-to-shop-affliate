import { describe, expect, it } from 'vitest';
import { MODEL_IMAGE_KEY, runPosterChecks, type PosterCheckItem } from '@/lib/poster/poster-checks';
import { posterFileName } from '@/lib/poster/poster-file-name';

const model = { width: 1080, height: 1920 };
const make = (id: string, overrides: Partial<PosterCheckItem> = {}): PosterCheckItem => ({
  id,
  name: `Món ${id}`,
  side: 'left',
  order: 0,
  anchor: { x: 50, y: 50 },
  affiliateUrl: 'https://shop.example/x',
  price: 100000,
  ...overrides,
});
const run = (items: PosterCheckItem[], extra: { status?: 'draft' | 'published'; failedImages?: string[] } = {}) =>
  runPosterChecks({ status: extra.status ?? 'published', modelImage: model, items, failedImages: extra.failedImages ?? [] });
const ids = (checks: { id: string }[]) => checks.map((check) => check.id);

describe('runPosterChecks', () => {
  it('passes a complete published outfit', () => {
    const result = run([make('a'), make('b', { side: 'right' })]);
    expect(result.checks).toEqual([]);
    expect(result.blocked).toBe(false);
  });

  it('blocks when no item is visible', () => {
    const result = run([make('a', { hidden: true })]);
    expect(ids(result.checks)).toContain('no-items');
    expect(result.blocked).toBe(true);
  });

  it('ignores hidden items in every other check', () => {
    const result = run([make('a'), make('h', { hidden: true, anchor: undefined, price: undefined, affiliateUrl: '' })]);
    expect(result.checks).toEqual([]);
  });

  it('blocks a side with more than three visible items', () => {
    const items = [0, 1, 2, 3].map((i) => make(`l${i}`, { order: i, anchor: { x: 50, y: 10 + i * 20 } }));
    const check = run(items).checks.find((entry) => entry.id === 'too-many-left');
    expect(check).toMatchObject({ severity: 'error' });
    expect(check!.message).toContain('4');
  });

  it('blocks a visible item without an anchor', () => {
    const result = run([make('a', { anchor: undefined })]);
    expect(result.checks).toContainEqual(expect.objectContaining({ id: 'no-anchor-a', severity: 'error' }));
  });

  it('blocks an anchor that falls in the part of the photo the poster cuts off', () => {
    const result = run([make('a', { anchor: { x: 3, y: 40 } })]);
    expect(result.checks).toContainEqual(expect.objectContaining({ id: 'anchor-outside-a', severity: 'error' }));
  });

  it('blocks images that failed to load', () => {
    const result = run([make('a')], { failedImages: [MODEL_IMAGE_KEY, 'a'] });
    expect(ids(result.checks)).toEqual(expect.arrayContaining(['image-model', 'image-a']));
    expect(result.blocked).toBe(true);
  });

  it('warns about crossing connectors and names the pair', () => {
    const result = run([
      make('a', { name: 'Áo', order: 0, anchor: { x: 50, y: 86 } }),
      make('b', { name: 'Quần', order: 1, anchor: { x: 50, y: 32 } }),
    ]);
    const cross = result.checks.find((check) => check.id.startsWith('cross-'));
    expect(cross).toMatchObject({ severity: 'warning' });
    expect(cross!.message).toContain('"Áo"');
    expect(cross!.message).toContain('"Quần"');
    expect(result.blocked).toBe(false);
  });

  it('does not warn when connectors run side by side', () => {
    const result = run([
      make('a', { order: 0, anchor: { x: 50, y: 30 } }),
      make('b', { order: 1, anchor: { x: 50, y: 70 } }),
    ]);
    expect(ids(result.checks).some((id) => id.startsWith('cross-'))).toBe(false);
  });

  it('warns about missing price, missing link and a draft outfit without blocking', () => {
    const result = run([make('a', { price: undefined, affiliateUrl: '' })], { status: 'draft' });
    expect(ids(result.checks)).toEqual(['no-price', 'no-link', 'not-published']);
    expect(result.checks.every((check) => check.severity === 'warning')).toBe(true);
    expect(result.blocked).toBe(false);
  });

  it('reports flash sale only for visible items', () => {
    expect(run([make('a', { isFlashSale: true })]).hasFlashSale).toBe(true);
    expect(run([make('a'), make('h', { isFlashSale: true, hidden: true })]).hasFlashSale).toBe(false);
  });
});

describe('posterFileName', () => {
  it('uses the outfit number when there is one, else the slug', () => {
    expect(posterFileName({ number: 15, slug: 'a-b' })).toBe('under30ss-15-1080x1920.png');
    expect(posterFileName({ slug: 'a-b' })).toBe('under30ss-a-b-1080x1920.png');
  });
});
