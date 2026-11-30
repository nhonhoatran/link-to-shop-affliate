import type { OpsContent, OpsStepKey, OutfitOpsDto, OutfitStatus } from '@under30ss/shared';
import { formatAdminDate } from '@/lib/format-admin-date';
import { runPosterChecks, type PosterCheckItem } from '@/lib/poster/poster-checks';

export type FactItem = PosterCheckItem & { productCode?: string | undefined };

export interface OpsFactsInput {
  status: OutfitStatus;
  modelImage: { width: number; height: number };
  items: readonly FactItem[];
  content: OpsContent;
  /** Calendar day (YYYY-MM-DD); shown in UTC so no time zone moves it to another day. */
  metricsDueOn?: string | undefined;
}

const has = (value: string | undefined): boolean => (value ?? '').trim() !== '';
const presence = (label: string, value: string | undefined): string => `${label} ${has(value) ? 'có' : 'thiếu'}`;
const labelOf = (item: FactItem): string => item.productCode || item.name;

/** Informative "Tự kiểm" lines per milestone, computed from data already on the page. The tick gates are unchanged. */
export const buildStepFacts = ({ status, modelImage, items, content, metricsDueOn }: OpsFactsInput): Record<OpsStepKey, string[]> => {
  const visible = items.filter((item) => !item.hidden);
  const hidden = items.filter((item) => item.hidden);
  const side = (name: 'left' | 'right') => visible.filter((item) => item.side === name).length;
  const withCode = visible.filter((item) => has(item.productCode)).length;
  const noPrice = visible.filter((item) => item.price === undefined).length;

  const poster = runPosterChecks({ status, modelImage, items });
  const blocks = poster.checks.filter((check) => check.severity === 'error').length;
  const warnings = poster.checks.length - blocks;

  return {
    productsChecked: [
      visible.length === 0
        ? 'Chưa có món hiển thị nào.'
        : `${withCode}/${visible.length} món hiển thị có mã SP; ${noPrice} chưa có giá.`,
    ],
    outfitApproved: [
      `Thẻ hiển thị: cột trái ${side('left')}, cột phải ${side('right')}.`,
      hidden.length === 0 ? 'Không có món ẩn.' : `Món ẩn (${hidden.length}): ${hidden.map(labelOf).join(', ')}.`,
    ],
    imagesApproved: [],
    lookbookChecked: [`Kiểm tra poster: ${blocks} lỗi chặn xuất, ${warnings} cảnh báo (chưa tính ảnh tải lỗi).`],
    contentApproved: [
      `${presence('Caption', content.caption)}; ${presence('hashtag', content.hashtags)}; ${presence('comment ghim', content.pinnedComment)}.`,
    ],
    urlVerified: [],
    posted: [`${presence('Link TikTok', content.tiktokUrl)}; ${presence('ngày đăng', content.postedAt)}.`],
    // A calendar day (YYYY-MM-DD) is midnight UTC once parsed: format it in UTC so no time zone shifts the day.
    metricsReviewed: [metricsDueOn ? `Hạn xem số liệu: ${formatAdminDate(metricsDueOn, 'UTC')}.` : 'Chưa có hạn xem số liệu (cần đánh dấu đã đăng).'],
  };
};

export interface LinkCheckCounts {
  ok: number;
  error: number;
  unverified: number;
}

export const countLinkCheckItems = (linkCheck: NonNullable<OutfitOpsDto['linkCheck']>): LinkCheckCounts => ({
  ok: linkCheck.items.filter((item) => item.status === 'ok').length,
  error: linkCheck.items.filter((item) => item.status === 'error').length,
  unverified: linkCheck.items.filter((item) => item.status === 'unverified').length,
});
