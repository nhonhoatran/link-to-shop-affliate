import type { SyncRunIssueDto } from '@under30ss/shared';
import type { OutfitRecord } from '../../models/outfit-model';
import { errorTag } from '../automation/automation-lifecycle';
import { outfitRevalidationFor, type OutfitPathRef } from '../revalidate-web-service';
import { rowInfo, typedIssue, outfitKeyOf } from './sheet-outfit-issues';
import type { OutfitPlan } from './sheet-outfit-plan';
import { markMissing } from './sheet-outfit-write';
import type { SyncStepEnv } from './sheet-sync-steps';
import type { UnpublishBudget } from './sheet-unpublish-budget';

// A revalidate request carries at most 50 paths; each outfit adds two (slug and number).
const REVALIDATE_CHUNK = 20;
const MAX_LISTED = 8;
export const BUSY = 'Outfit đang được sửa ở nơi khác, thử lại lượt sau';

/**
 * All or nothing for this step: when the run's unpublish budget cannot cover every unpublish wanted here (a mistyped
 * status column must not take the site down), none happens and the held plans only get bookkeeping.
 */
export const reserveUnpublishes = (
  plans: OutfitPlan[],
  missing: OutfitRecord[],
  unpublishMissing: boolean,
  budget: UnpublishBudget,
): { allowMissing: boolean; issue?: SyncRunIssueDto } => {
  const wanted = plans.filter((plan) => plan.unpublish && !plan.held);
  const missingPublished = unpublishMissing ? missing.filter((record) => record.status === 'published') : [];
  const total = wanted.length + missingPublished.length;
  const remaining = budget.remaining;
  if (budget.reserve(total)) return { allowMissing: unpublishMissing };
  for (const plan of wanted) plan.held = 'unpublish-guard';
  const listed = [...wanted.map((plan) => plan.row.key), ...missingPublished.map(outfitKeyOf)];
  const names = listed.slice(0, MAX_LISTED).join(', ') + (listed.length > MAX_LISTED ? '…' : '');
  return {
    allowMissing: false,
    issue: typedIssue(
      'sheet-unpublish-blocked',
      'critical',
      'outfit',
      0,
      'unpublish-guard',
      `Lượt này định gỡ đăng ${total} outfit (${names}), vượt giới hạn còn lại ${remaining}/${budget.limit} — đã không gỡ outfit nào. Kiểm tra cột Trạng thái trong Sheet; nếu đúng ý, tăng giới hạn trong Cài đặt rồi chạy lại`,
    ),
  };
};

export const settleMissing = async (env: SyncStepEnv, missing: OutfitRecord[], allowUnpublish: boolean, now: Date, issues: SyncRunIssueDto[], refs: OutfitPathRef[]): Promise<void> => {
  for (const record of missing) {
    const key = outfitKeyOf(record);
    const unpublish = allowUnpublish && record.status === 'published';
    const outcome = unpublish ? 'đã gỡ đăng (chuyển nháp)' : record.status === 'published' ? 'vẫn giữ đang đăng' : 'giữ nguyên (đang là nháp)';
    issues.push(typedIssue('sheet-row-removed', 'warning', 'outfit', 0, key, `Outfit ${key} không còn dòng trong Sheet: ${outcome}`));
    if (!env.apply) continue;
    if ((await markMissing(record, unpublish, now)) === 'conflict') issues.push(rowInfo('outfit', 0, key, BUSY));
    else if (unpublish) refs.push({ slug: record.slug, number: record.number });
  }
};

export const revalidateOutfits = async (env: SyncStepEnv, refs: OutfitPathRef[]): Promise<void> => {
  for (let start = 0; start < refs.length; start += REVALIDATE_CHUNK) {
    try {
      await env.ctx.revalidate(outfitRevalidationFor(...refs.slice(start, start + REVALIDATE_CHUNK)));
    } catch (error) {
      console.warn(`[sheet-sync] revalidate failed: ${errorTag(error)}`);
    }
  }
};
