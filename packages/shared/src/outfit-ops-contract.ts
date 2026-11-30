import { z } from 'zod';
import type { OutfitStatus } from './outfit-schemas';

/**
 * Operations progress of one outfit, following the six-step SOP and its three approvals.
 * The order is the order of the SOP; a milestone can only be reached after every earlier one.
 */
export const OPS_STEP_KEYS = [
  'productsChecked', // step 1: products imported and checked
  'outfitApproved', // approval 1: outfit finalised
  'imagesApproved', // approval 2: images approved
  'lookbookChecked', // step 4: lookbook built and checked, PNG exported
  'contentApproved', // approval 3: content bundle approved
  'urlVerified', // step 5: real URL and every destination checked = ready to post
  'posted', // step 5: posted on TikTok, pinned comment set
  'metricsReviewed', // step 6: post confirmed, metrics reviewed after a few days
] as const;
export type OpsStepKey = (typeof OPS_STEP_KEYS)[number];
export const opsStepKeySchema = z.enum(OPS_STEP_KEYS);

/** Furthest milestone reached without gaps; `new` before the first one. */
export const OPS_STAGES = ['new', ...OPS_STEP_KEYS] as const;
export type OpsStage = (typeof OPS_STAGES)[number];
export const opsStageSchema = z.enum(OPS_STAGES);

export interface OpsStepState {
  /** ISO timestamp of the check. */
  doneAt: string;
  /** Email of the admin who checked it. */
  by: string;
}
export type OpsSteps = Partial<Record<OpsStepKey, OpsStepState>>;

const isTikTokUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && /(^|\.)tiktok\.com$/i.test(url.hostname);
  } catch {
    return false;
  }
};

export const POSTED_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const isCalendarDate = (value: string): boolean => {
  if (!POSTED_DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};

/** Content bundle sent for approval 3 plus the posting details and the hand-over note. */
export const opsContentSchema = z.strictObject({
  caption: z.string().max(4000).optional(),
  hashtags: z.string().max(500).optional(),
  pinnedComment: z.string().max(500).optional(),
  tiktokUrl: z.union([z.literal(''), z.string().max(2048).refine(isTikTokUrl, 'Link must be an https://…tiktok.com URL')]).optional(),
  /** Calendar date of the post (YYYY-MM-DD, admin time zone). */
  postedAt: z.union([z.literal(''), z.string().refine(isCalendarDate, 'Date must be YYYY-MM-DD')]).optional(),
  handoffNote: z.string().max(4000).optional(),
});
export type OpsContent = z.infer<typeof opsContentSchema>;

/**
 * Automatic destination check. `unverified` means the shop refused or was too slow (403, 429, timeout):
 * a person has to open the link. `error` is a dead or unsafe link (4xx/5xx, no connection, redirect to http or
 * an internal host).
 */
export const LINK_CHECK_ITEM_STATUSES = ['ok', 'error', 'unverified'] as const;
export type LinkCheckItemStatus = (typeof LINK_CHECK_ITEM_STATUSES)[number];
export const LINK_CHECK_PAGE_STATUSES = ['ok', 'error', 'skipped'] as const;
export type LinkCheckPageStatus = (typeof LINK_CHECK_PAGE_STATUSES)[number];

export interface LinkCheckItemResult {
  itemId: string;
  name: string;
  status: LinkCheckItemStatus;
  httpStatus?: number;
  /** Host the link ended on after redirects. */
  finalHost?: string;
  /** Vietnamese explanation for error / unverified. */
  message?: string;
}

export interface LinkCheckPageResult {
  /** `skipped` for a draft outfit (no public page yet). */
  status: LinkCheckPageStatus;
  /** Public path that was opened, e.g. `/12` or `/look/<slug>`. */
  path?: string;
  httpStatus?: number;
  message?: string;
}

/** The last run only; a new run replaces it. Never ticks a milestone. */
export interface LinkCheckResult {
  /** ISO timestamp of the run. */
  checkedAt: string;
  page: LinkCheckPageResult;
  items: LinkCheckItemResult[];
}

export interface OutfitOpsDto {
  stage: OpsStage;
  steps: OpsSteps;
  content: OpsContent;
  /** Day (YYYY-MM-DD) from which metrics should be reviewed; only while posted and not yet reviewed. */
  metricsDueOn?: string;
  /** Result of the last destination check; absent until one was run. */
  linkCheck?: LinkCheckResult;
}

export const setOpsStepRequestSchema = z.strictObject({ done: z.boolean() });
export type SetOpsStepRequest = z.infer<typeof setOpsStepRequestSchema>;

/** Full replacement of the content bundle. */
export const updateOpsContentRequestSchema = opsContentSchema;
export type UpdateOpsContentRequest = OpsContent;

export const computeOpsStage = (steps: OpsSteps): OpsStage => {
  let stage: OpsStage = 'new';
  for (const key of OPS_STEP_KEYS) {
    if (!steps[key]) break;
    stage = key;
  }
  return stage;
};

export type OpsGateFailure = 'PREVIOUS_STEP' | 'NOT_PUBLISHED' | 'POST_DETAILS_MISSING' | 'POSTED_NEEDS_DETAILS';

export const OPS_GATE_MESSAGES: Record<OpsGateFailure, string> = {
  PREVIOUS_STEP: 'Cần hoàn tất các bước trước đó theo thứ tự',
  NOT_PUBLISHED: 'Outfit phải đang đăng để kiểm tra URL thật',
  POST_DETAILS_MISSING: 'Nhập link TikTok và ngày đăng trước khi đánh dấu đã đăng',
  POSTED_NEEDS_DETAILS: 'Outfit đã đánh dấu đã đăng: không được xoá link TikTok hoặc ngày đăng',
};

export interface OpsGateContext {
  status: OutfitStatus;
  content: OpsContent;
}

export type OpsStepChange = { ok: true; steps: OpsSteps } | { ok: false; reason: OpsGateFailure };

/**
 * Checking a step keeps an existing stamp. Unchecking clears that step and every later one, because a
 * later approval no longer holds once an earlier one is withdrawn.
 */
export const applyOpsStepChange = (
  steps: OpsSteps,
  key: OpsStepKey,
  done: boolean,
  context: OpsGateContext,
  stamp: OpsStepState,
): OpsStepChange => {
  const index = OPS_STEP_KEYS.indexOf(key);
  if (!done) {
    const next: OpsSteps = { ...steps };
    for (const later of OPS_STEP_KEYS.slice(index)) delete next[later];
    return { ok: true, steps: next };
  }
  if (steps[key]) return { ok: true, steps };
  if (OPS_STEP_KEYS.slice(0, index).some((earlier) => !steps[earlier])) return { ok: false, reason: 'PREVIOUS_STEP' };
  if (key === 'urlVerified' && context.status !== 'published') return { ok: false, reason: 'NOT_PUBLISHED' };
  if (key === 'posted' && (!context.content.tiktokUrl || !context.content.postedAt)) {
    return { ok: false, reason: 'POST_DETAILS_MISSING' };
  }
  return { ok: true, steps: { ...steps, [key]: stamp } };
};

/** A posted outfit must keep the post link and date it was marked with. */
export const checkOpsContentChange = (steps: OpsSteps, content: OpsContent): OpsGateFailure | null =>
  steps.posted && (!content.tiktokUrl || !content.postedAt) ? 'POSTED_NEEDS_DETAILS' : null;

export const OUTFIT_OPS_PATHS = {
  ops: '/api/admin/outfits/:id/ops',
  step: '/api/admin/outfits/:id/ops/steps/:step',
  content: '/api/admin/outfits/:id/ops/content',
  linkCheck: '/api/admin/outfits/:id/link-check',
} as const;

export const outfitOpsUrl = {
  ops: (id: string) => `/api/admin/outfits/${encodeURIComponent(id)}/ops`,
  step: (id: string, step: OpsStepKey) => `/api/admin/outfits/${encodeURIComponent(id)}/ops/steps/${step}`,
  content: (id: string) => `/api/admin/outfits/${encodeURIComponent(id)}/ops/content`,
  /** POST runs the check and answers with the updated OutfitOpsDto. */
  linkCheck: (id: string) => `/api/admin/outfits/${encodeURIComponent(id)}/link-check`,
};
