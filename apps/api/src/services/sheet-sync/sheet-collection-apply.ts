import type { SyncRunIssueDto, SyncTabCounts } from '@under30ss/shared';
import type { Types } from 'mongoose';
import type { CollectionRecord } from '../../models/collection-model';
import { errorTag } from '../automation/automation-lifecycle';
import { collectionRevalidation } from '../revalidate-web-service';
import { planDiffers, slugMismatch, type CollectionPlan } from './sheet-collection-plan';
import { createCollectionFromPlan, demoteToDraft, hasPublishedMember, markMissing, recordMembers, syncMemberships, touchSeen, updateCollectionFromPlan } from './sheet-collection-write';
import { rowInfo, rowWarning, typedIssue } from './sheet-outfit-issues';
import type { SyncStepEnv } from './sheet-sync-steps';

// A revalidate request carries at most 50 paths; each collection adds at most two.
const REVALIDATE_CHUNK = 20;
const MAX_LISTED = 8;
const BUSY = 'Collection đang được sửa ở nơi khác, thử lại lượt sau';

export interface CollectionApplyResult {
  counts: Pick<SyncTabCounts, 'create' | 'update' | 'unchanged' | 'skip' | 'error'>;
  issues: SyncRunIssueDto[];
}

export interface CollectionApplyInput {
  env: SyncStepEnv;
  plans: CollectionPlan[];
  /** Sheet-owned collections whose row is gone from the tab. */
  missing: CollectionRecord[];
  /** False when a row's code cannot be read: that row may be one of the "missing" collections. */
  missingMayUnpublish: boolean;
  now: Date;
}

/**
 * All or nothing, drawing on the budget the outfit step already used: when it cannot cover every unpublish wanted here,
 * none happens and those collections keep their status.
 */
const reserveUnpublishes = (plans: CollectionPlan[], missing: CollectionRecord[], unpublishMissing: boolean, env: SyncStepEnv): { allowMissing: boolean; issue?: SyncRunIssueDto } => {
  const wanted = plans.filter((plan) => plan.unpublish);
  const missingPublished = unpublishMissing ? missing.filter((record) => record.status === 'published') : [];
  const total = wanted.length + missingPublished.length;
  const budget = env.unpublishBudget;
  const remaining = budget.remaining;
  if (budget.reserve(total)) return { allowMissing: unpublishMissing };
  for (const plan of wanted) {
    plan.held = true;
    plan.unpublish = false;
    plan.next.status = plan.existing!.status;
  }
  const names = [...wanted.map((plan) => plan.row.code), ...missingPublished.map((record) => record.sheetSource?.key.replace('sheet:collection:', '') ?? record.slug)];
  const listed = names.slice(0, MAX_LISTED).join(', ') + (names.length > MAX_LISTED ? '…' : '');
  return {
    allowMissing: false,
    issue: typedIssue(
      'sheet-unpublish-blocked',
      'critical',
      'collection',
      0,
      'collection-unpublish-guard',
      `Lượt này định gỡ đăng ${total} collection (${listed}), vượt giới hạn còn lại ${remaining}/${budget.limit} — đã không gỡ collection nào. Kiểm tra cột Trạng thái trong Sheet; nếu đúng ý, tăng giới hạn trong Cài đặt rồi chạy lại`,
    ),
  };
};

const settleMissing = async (env: SyncStepEnv, missing: CollectionRecord[], allowUnpublish: boolean, now: Date, issues: SyncRunIssueDto[], slugs: string[]): Promise<void> => {
  for (const record of missing) {
    const code = record.sheetSource?.key.replace('sheet:collection:', '') ?? record.slug;
    const unpublish = allowUnpublish && record.status === 'published';
    const outcome = unpublish ? 'đã gỡ đăng (chuyển nháp)' : record.status === 'published' ? 'vẫn giữ đang đăng' : 'giữ nguyên (đang là nháp)';
    issues.push(typedIssue('sheet-row-removed', 'warning', 'collection', 0, code, `Collection ${code} không còn dòng trong Sheet: ${outcome}`));
    if (!env.apply) continue;
    if ((await markMissing(record, unpublish, now)) === 'conflict') issues.push(rowInfo('collection', 0, code, BUSY));
    else if (unpublish) slugs.push(record.slug);
  }
};

/**
 * An add refused at write time (an outfit reached its limit meanwhile) may have been the only published member the
 * plan counted: re-check, and keep the collection a draft rather than publish an empty page. Returns true when demoted.
 */
const recheckAfterFailedAdd = async (plan: CollectionPlan, id: Types.ObjectId, issues: SyncRunIssueDto[]): Promise<boolean> => {
  const { row } = plan;
  issues.push(rowWarning('collection', row.row, row.code, `Chưa thêm được một số outfit vào ${row.code} (vừa đạt giới hạn collection), thử lại lượt sau`));
  if (plan.next.status !== 'published' || plan.held || (await hasPublishedMember(id))) return false;
  plan.next.status = 'draft';
  plan.unpublish = plan.existing?.status === 'published';
  issues.push(rowWarning('collection', row.row, row.code, `Để nháp ${row.code}: sau khi thêm outfit thất bại, collection chưa có outfit nào đã đăng`));
  return true;
};

const revalidateCollections = async (env: SyncStepEnv, slugs: string[]): Promise<void> => {
  for (let start = 0; start < slugs.length; start += REVALIDATE_CHUNK) {
    try {
      await env.ctx.revalidate(collectionRevalidation(...slugs.slice(start, start + REVALIDATE_CHUNK)));
    } catch (error) {
      console.warn(`[sheet-sync] revalidate failed: ${errorTag(error)}`);
    }
  }
};

export const applyCollectionPlans = async ({ env, plans, missing, missingMayUnpublish, now }: CollectionApplyInput): Promise<CollectionApplyResult> => {
  const { apply, settings } = env;
  const counts: CollectionApplyResult['counts'] = { create: 0, update: 0, unchanged: 0, skip: 0, error: 0 };
  const issues: SyncRunIssueDto[] = [];
  const usable = plans.filter((plan) => !plan.failed);
  counts.error += plans.length - usable.length;
  const guard = reserveUnpublishes(usable, missing, settings.removedRowAction === 'draft' && missingMayUnpublish, env);
  if (guard.issue) issues.push(guard.issue);

  const seen: { id: Types.ObjectId; pagePath: string }[] = [];
  const slugs: string[] = [];
  // Pages already written are revalidated even when a lost lease aborts the loop.
  try {
    for (const plan of usable) {
      const { row, existing } = plan;
      await env.renew?.();
      if (!existing) {
        if (!apply) {
          counts.create += 1;
          continue;
        }
        const created = await createCollectionFromPlan(plan, now);
        if (created.status === 'conflict' || !created.id) {
          counts.skip += 1;
          issues.push(rowWarning('collection', row.row, row.code, `Chưa tạo được collection ${row.code}: đường dẫn vừa bị dùng ở nơi khác, thử lại lượt sau`));
          continue;
        }
        issues.push(...slugMismatch(row, created.slug));
        const members = await syncMemberships(created.id, plan);
        await recordMembers(created.id, members.memberIds);
        if (members.failedAdd && (await recheckAfterFailedAdd(plan, created.id, issues))) await demoteToDraft(created.id);
        counts.create += 1;
        if (plan.next.status === 'published') slugs.push(created.slug);
        continue;
      }

      if (!planDiffers(plan)) {
        counts.unchanged += 1;
        seen.push({ id: existing._id, pagePath: row.pagePath });
        continue;
      }
      if (apply) {
        const members = await syncMemberships(existing._id, plan);
        if (members.failedAdd) await recheckAfterFailedAdd(plan, existing._id, issues);
        if ((await updateCollectionFromPlan(plan, members.memberIds, now)) === 'conflict') {
          counts.skip += 1;
          issues.push(rowInfo('collection', row.row, row.code, BUSY));
          // Memberships were already written; a published page still shows them.
          if (existing.status === 'published') slugs.push(existing.slug);
          continue;
        }
      }
      counts.update += 1;
      if (plan.next.status === 'published' || plan.unpublish) slugs.push(existing.slug);
    }

    if (apply) await touchSeen(seen, now);
    await settleMissing(env, missing, guard.allowMissing, now, issues, slugs);
  } finally {
    if (apply && slugs.length > 0) await revalidateCollections(env, slugs);
  }
  return { counts, issues };
};

