import type { ImageRef, OutfitItem, OutfitStatus, SyncRunIssueDto } from '@under30ss/shared';
import type { OutfitRecord } from '../../models/outfit-model';
import { toOutfit } from '../outfit-mapper';
import { BAD_IMAGE_LINK } from './sheet-drive-link';
import type { PlannedFetch } from './sheet-image-sources';
import { rowError, rowInfo, rowWarning } from './sheet-outfit-issues';
import type { ItemRow } from './sheet-outfit-item-rows';
import { composeItems, normalizeTracked, type TrackedItem } from './sheet-outfit-items';
import { outfitRuleMessages } from '../sheet-import/outfit-rule-messages';
import { publishBlockers } from './sheet-outfit-rules';
import type { OutfitRow } from './sheet-outfit-rows';

export const PLACEHOLDER_MODEL_IMAGE: ImageRef = { key: 'public/model/placeholder.webp', width: 1, height: 1 };

export interface OutfitPlan {
  row: OutfitRow;
  existing?: OutfitRecord;
  /** An outfit with this number existed without Sheet bookkeeping and is being adopted. */
  linked: boolean;
  next: {
    title: string;
    status: OutfitStatus;
    modelImage: ImageRef;
    modelSource?: { url: string; key: string };
    items: OutfitItem[];
    tracked: TrackedItem[];
  };
  /** Content changes known before any download; downloads add to it as they succeed. */
  changed: boolean;
  fetches: PlannedFetch[];
  /** The Sheet wants a published outfit back to draft. */
  unpublish: boolean;
  /** Content stays as it is this run; only bookkeeping is written. */
  held?: 'unpublish-guard' | 'publish-blocked' | 'invalid';
  /** A new outfit that could not be created now (image failed or postponed). */
  unavailable: boolean;
  /** Set when the row cannot be used at all. */
  failed: boolean;
  issues: SyncRunIssueDto[];
}

export interface PlanInput {
  row: OutfitRow;
  existing?: OutfitRecord;
  items: readonly ItemRow[];
  listedCodes: ReadonlySet<string>;
  canRemoveItems: boolean;
}

const sameSource = (a?: { url?: string; key?: string }, b?: { url?: string; key?: string }): boolean => a?.url === b?.url && a?.key === b?.key;

/** Whether writing this plan would change the stored outfit (call again after downloads: a failed one changes nothing). */
export const planDiffers = (plan: OutfitPlan): boolean => {
  const { existing, next } = plan;
  if (!existing) return true;
  const source = existing.sheetSource;
  return (
    plan.changed ||
    !source ||
    next.title !== existing.title ||
    next.status !== existing.status ||
    next.modelImage.key !== existing.modelImage.key ||
    !sameSource(next.modelSource, source.modelImage) ||
    normalizeTracked(next.tracked) !== normalizeTracked(source.items ?? [])
  );
};

const blockersOf = (plan: OutfitPlan): string[] =>
  publishBlockers({ slug: plan.existing?.slug ?? `outfit-${plan.row.number}`, title: plan.next.title, modelImage: plan.next.modelImage, items: plan.next.items });

const blockedIssue = (plan: OutfitPlan, blockers: string[]): SyncRunIssueDto =>
  rowWarning('outfit', plan.row.row, plan.row.key, `Muốn đăng nhưng chưa đăng được: ${blockers.join('; ')}`);

/** Downloads only drop items (failed or postponed): an outfit about to go live is checked again once they are done. */
export const recheckPublish = (plan: OutfitPlan): void => {
  if (plan.next.status !== 'published' || plan.existing?.status === 'published') return;
  const blockers = blockersOf(plan);
  if (blockers.length === 0) return;
  plan.next.status = 'draft';
  plan.issues.push(blockedIssue(plan, blockers));
};

export const planOutfit = ({ row, existing, items, listedCodes, canRemoveItems }: PlanInput): OutfitPlan => {
  const current = existing ? toOutfit(existing) : undefined;
  const source = existing?.sheetSource;
  const issues: SyncRunIssueDto[] = [];
  const plan: OutfitPlan = {
    row,
    ...(existing ? { existing } : {}),
    linked: Boolean(existing && !source),
    next: { title: row.title || current?.title || '', status: 'draft', modelImage: current?.modelImage ?? PLACEHOLDER_MODEL_IMAGE, items: [], tracked: [] },
    changed: !existing,
    fetches: [],
    unpublish: false,
    unavailable: false,
    failed: false,
    issues,
  };
  if (!current && (!row.title || !row.image)) {
    plan.failed = true;
    issues.push(rowError('outfit', row.row, row.key, !row.title ? 'Thiếu tên outfit (cần để tạo outfit mới)' : (row.imageProblem ?? `Thiếu ảnh mẫu — ${BAD_IMAGE_LINK}`)));
    return plan;
  }

  const recorded = source?.modelImage;
  if (current && !recorded && row.image) plan.next.modelSource = { url: row.image.url, key: current.modelImage.key };
  else if (recorded) plan.next.modelSource = { url: recorded.url, key: recorded.key };
  if (current && row.imageProblem) issues.push(rowWarning('outfit', row.row, row.key, `${row.imageProblem}; giữ ảnh hiện tại`));
  const image = row.image;
  const refresh = Boolean(current && recorded && image && image.url !== recorded.url && current.modelImage.key === recorded.key);
  if (image && (!current || refresh)) {
    plan.fetches.push({
      kind: 'model',
      label: 'ảnh mẫu',
      fetchUrl: image.fetchUrl,
      drive: Boolean(image.driveId),
      blocksOutfit: !current,
      onStored: (stored) => {
        plan.next.modelImage = stored;
        plan.next.modelSource = { url: image.url, key: stored.key };
      },
      onUnavailable: () => {
        if (!current) plan.unavailable = true;
      },
    });
  }

  const composed = composeItems({
    outfitKey: row.key,
    existing: current?.items ?? [],
    tracked: source?.items ?? [],
    rows: items,
    listedCodes,
    canRemove: canRemoveItems,
    onImageChange: () => {
      plan.changed = true;
    },
  });
  plan.next.items = composed.items;
  plan.next.tracked = composed.tracked;
  plan.changed ||= composed.changed;
  plan.fetches.push(...composed.fetches);
  issues.push(...composed.issues);

  // Whatever the status, a write must pass what the admin form would accept (a published outfit's anchors are checked below).
  const invalid = outfitRuleMessages(
    { slug: existing?.slug ?? `outfit-${row.number}`, number: row.number, title: plan.next.title, seoDescription: existing?.seoDescription, modelImage: plan.next.modelImage, status: 'draft', showArrows: current?.showArrows ?? false },
    plan.next.items,
  );
  if (invalid.length > 0) {
    issues.push(rowError('outfit', row.row, row.key, `Dữ liệu không hợp lệ nên chưa ghi: ${[...new Set(invalid)].join('; ')}`));
    plan.fetches = [];
    if (existing) plan.held = 'invalid';
    else plan.failed = true;
    return plan;
  }

  plan.next.status = row.wantsPublished ? 'published' : 'draft';
  if (!row.statusText) issues.push(rowWarning('outfit', row.row, row.key, 'Trạng thái trống, coi là nháp'));
  if (row.wantsPublished) {
    const blockers = blockersOf(plan);
    if (blockers.length > 0) {
      issues.push(blockedIssue(plan, blockers));
      plan.next.status = current?.status === 'published' ? 'published' : 'draft';
      if (current?.status === 'published') plan.held = 'publish-blocked';
    }
  }
  plan.unpublish = current?.status === 'published' && plan.next.status === 'draft';
  if (plan.linked) issues.push(rowInfo('outfit', row.row, row.key, `Đã liên kết outfit #${row.number} có sẵn trên web (giữ ảnh hiện có, từ nay Sheet quản lý tên, trạng thái và món)`));
  return plan;
};
