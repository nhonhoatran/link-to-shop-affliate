import type { LinkCheckPageResult, LinkCheckResult, OutfitOpsDto } from '@under30ss/shared';
import type { Env } from '../config/env-config';
import type { ExternalIo } from '../lib/external-io';
import { isObjectId } from '../lib/object-id';
import { OutfitModel, type OutfitItemDoc, type OutfitRecord } from '../models/outfit-model';
import { storeOutfitLinkCheck } from './outfit-ops-service';
import { checkLink, USER_AGENT } from './url-probe-service';

const PAGE_TIMEOUT_MS = 8000;
const CONCURRENCY = 4;

/** Runs `task` over `values` with at most `limit` in flight; results keep the input order. */
const mapWithLimit = async <T, R>(values: T[], limit: number, task: (value: T) => Promise<R>): Promise<R[]> => {
  const results = new Array<R>(values.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < values.length) {
      const index = next++;
      results[index] = await task(values[index]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, values.length) }, worker));
  return results;
};

/** Trusted internal host: the origin of WEB_REVALIDATE_URL, so this call deliberately skips the SSRF guard. */
const checkPublicPage = async (outfit: Pick<OutfitRecord, 'status' | 'slug' | 'number'>, env: Env, io: ExternalIo): Promise<LinkCheckPageResult> => {
  if (outfit.status !== 'published') return { status: 'skipped' };
  const path = typeof outfit.number === 'number' ? `/${outfit.number}` : `/look/${outfit.slug}`;
  try {
    const response = await (io.fetch ?? fetch)(`${new URL(env.WEB_REVALIDATE_URL).origin}${path}`, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
    });
    await response.body?.cancel().catch(() => undefined);
    return response.status === 200
      ? { status: 'ok', path, httpStatus: 200 }
      : { status: 'error', path, httpStatus: response.status, message: `Trang khách trả lỗi HTTP ${response.status}` };
  } catch {
    return { status: 'error', path, message: 'Không mở được trang khách (web không phản hồi)' };
  }
};

const isChecked = (item: OutfitItemDoc): boolean => !item.hidden && item.affiliateUrl.trim() !== '';

/**
 * Checks the public page and the affiliate link of every visible item, then stores the result as `ops.linkCheck`
 * (replacing the previous run, outfit updatedAt untouched). Returns null for an unknown outfit.
 */
export const runOutfitLinkCheck = async (id: string, env: Env, io: ExternalIo = {}): Promise<OutfitOpsDto | null> => {
  if (!isObjectId(id)) return null;
  const outfit = await OutfitModel.findById(id).select({ status: 1, slug: 1, number: 1, items: 1 }).lean<OutfitRecord>();
  if (!outfit) return null;

  const items = outfit.items.filter(isChecked);
  const [page, outcomes] = await Promise.all([
    checkPublicPage(outfit, env, io),
    mapWithLimit(items, CONCURRENCY, (item) => checkLink(item.affiliateUrl.trim(), io)),
  ]);
  const result: LinkCheckResult = {
    checkedAt: new Date().toISOString(),
    page,
    items: items.map((item, index) => ({ itemId: item.id, name: item.name, ...outcomes[index]! })),
  };
  return storeOutfitLinkCheck(id, result, env);
};
