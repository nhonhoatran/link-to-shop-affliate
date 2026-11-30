import type { LinkCheckItemResult, LinkCheckPageResult, LinkCheckResult, OutfitOpsDto } from '@under30ss/shared';
import type { Env } from '../config/env-config';
import type { ExternalIo } from '../lib/external-io';
import { isObjectId } from '../lib/object-id';
import { OutfitModel, type OutfitItemDoc, type OutfitRecord } from '../models/outfit-model';
import { GuardedHttpError, guardedGet, readBodyCapped } from './guarded-https';
import { storeOutfitLinkCheck } from './outfit-ops-service';

const MAX_REDIRECTS = 5;
const LINK_TIMEOUT_MS = 8000;
const PAGE_TIMEOUT_MS = 8000;
const MAX_BODY_BYTES = 64 * 1024;
const CONCURRENCY = 4;
const USER_AGENT = 'Under30ssLinkCheck/1.0';

const BLOCKED_BY_SHOP = 'Shop chặn kiểm tra tự động hoặc phản hồi quá chậm — cần mở link bằng tay';
const failedStatus = (status: number) => `Link trả lỗi HTTP ${status}`;
const REASON_MESSAGES: Record<string, string> = {
  'not-https': 'Link (hoặc nơi chuyển hướng tới) không phải https',
  blocked: 'Link trỏ tới địa chỉ nội bộ hoặc không được phép',
  connect: 'Không kết nối được tới shop (hoặc địa chỉ nội bộ bị chặn)',
  'too-many-redirects': 'Link chuyển hướng quá nhiều lần',
  'too-large': 'Phản hồi quá lớn',
};

type LinkOutcome = Pick<LinkCheckItemResult, 'status' | 'httpStatus' | 'finalHost' | 'message'>;

const checkLink = async (url: string, io: ExternalIo): Promise<LinkOutcome> => {
  try {
    return await guardedGet(
      url,
      { timeoutMs: LINK_TIMEOUT_MS, maxRedirects: MAX_REDIRECTS, headers: { 'User-Agent': USER_AGENT, Accept: '*/*' }, lookup: io.lookup, request: io.request },
      async (response, finalUrl) => {
        const httpStatus = response.statusCode ?? 0;
        // Only the status matters; read a little so the connection ends cleanly, ignore stream errors.
        await readBodyCapped(response, MAX_BODY_BYTES, true).catch(() => undefined);
        const finalHost = finalUrl.hostname;
        if (httpStatus >= 200 && httpStatus < 300) return { status: 'ok', httpStatus, finalHost };
        if (httpStatus === 403 || httpStatus === 429) return { status: 'unverified', httpStatus, finalHost, message: BLOCKED_BY_SHOP };
        return { status: 'error', httpStatus, finalHost, message: failedStatus(httpStatus) };
      },
    );
  } catch (error) {
    if (error instanceof GuardedHttpError) {
      if (error.reason === 'timeout') return { status: 'unverified', message: BLOCKED_BY_SHOP };
      return { status: 'error', message: REASON_MESSAGES[error.reason] ?? REASON_MESSAGES.connect! };
    }
    return { status: 'error', message: REASON_MESSAGES.connect! };
  }
};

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
