import { OPS_STEP_KEYS, type OpsContent, type OpsStepKey, type OpsSteps, type OutfitStatus } from '@under30ss/shared';
import { OPS_STEP_COPY } from '@/components/admin/ops/ops-copy';

export interface OpsNoticeInput {
  number?: number | undefined;
  status: OutfitStatus;
  steps: OpsSteps;
  /** Day (YYYY-MM-DD) from which metrics should be reviewed. */
  metricsDueOn?: string | undefined;
  /** Today (YYYY-MM-DD) in the admin time zone. */
  today: string;
}

/** Warnings shown at the top of the operations page, most urgent first. */
export const buildOpsNotices = ({ number, status, steps, metricsDueOn, today }: OpsNoticeInput): string[] => {
  const notices: string[] = [];
  if (number === undefined) notices.push('Outfit chưa có số: link TikTok /<số> chưa dùng được. Đặt số trong trang sửa outfit.');
  if (steps.posted && status !== 'published') {
    notices.push('Outfit đã đánh dấu đăng TikTok nhưng đang là bản nháp: khách mở link trong comment ghim sẽ gặp 404.');
  }
  if (metricsDueOn && !steps.metricsReviewed && metricsDueOn <= today) {
    notices.push('Đã đến hạn xem số liệu bài đăng.');
  }
  return notices;
};

/** First milestone that is not checked yet, or undefined when all eight are. */
export const nextOpsStep = (steps: OpsSteps): OpsStepKey | undefined => OPS_STEP_KEYS.find((key) => !steps[key]);

export interface HandoffItem {
  name: string;
  productCode?: string | undefined;
  price?: number | undefined;
  affiliateUrl: string;
  hidden?: boolean | undefined;
}

/** Starting text for the hand-over note: outfit header, finished steps, files, unchecked items, next step. */
export const buildHandoffNoteTemplate = (input: {
  number?: number | undefined;
  title: string;
  steps: OpsSteps;
  items: readonly HandoffItem[];
}): string => {
  const { number, title, steps, items } = input;
  const done = OPS_STEP_KEYS.filter((key) => steps[key]).map((key) => OPS_STEP_COPY[key].label);
  const next = nextOpsStep(steps);
  const unchecked = items
    .filter((item) => !item.hidden)
    .flatMap((item) => {
      const missing = [item.productCode ? '' : 'mã SP', item.price === undefined ? 'giá' : '', item.affiliateUrl ? '' : 'link'].filter(Boolean);
      return missing.length > 0 ? [`${item.productCode ?? item.name}: thiếu ${missing.join(', ')}`] : [];
    });
  return [
    `Outfit ${number !== undefined ? `#${number}` : '(chưa có số)'} · ${title}`,
    `Bước đã xong: ${done.length > 0 ? done.join('; ') : 'chưa có'}`,
    'File đang dùng: ',
    `Mục chưa kiểm: ${unchecked.length > 0 ? unchecked.join('; ') : ''}`,
    `Bước kế tiếp: ${next ? OPS_STEP_COPY[next].label : 'đã xong tất cả'}`,
  ].join('\n');
};

/** Public short link `<origin>/<số>`; empty without a number. */
export const outfitShortUrl = (origin: string, number: number | undefined): string =>
  number === undefined ? '' : `${origin.replace(/\/+$/, '')}/${number}`;

/** "Link từng món: <origin>/<số>" for the pinned comment; empty without a number. */
export const buildPinnedCommentSuggestion = (origin: string, number: number | undefined): string =>
  number === undefined ? '' : `Link từng món: ${outfitShortUrl(origin, number)}`;

/** Fields of the content form as strings; the API stores the empty string for "not set". */
export type OpsContentValues = Required<OpsContent>;

export const toContentValues = (content: OpsContent): OpsContentValues => ({
  caption: content.caption ?? '',
  hashtags: content.hashtags ?? '',
  pinnedComment: content.pinnedComment ?? '',
  tiktokUrl: content.tiktokUrl ?? '',
  postedAt: content.postedAt ?? '',
  handoffNote: content.handoffNote ?? '',
});
