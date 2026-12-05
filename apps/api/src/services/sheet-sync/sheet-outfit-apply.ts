import type { SyncRunIssueDto, SyncTabCounts } from '@under30ss/shared';
import type { OutfitRecord } from '../../models/outfit-model';
import type { OutfitPathRef } from '../revalidate-web-service';
import { pruneFailures } from './sheet-image-failures';
import { runFetchQueue, type FetchBudget, type FetchProblem } from './sheet-image-sources';
import { rowError, rowInfo, rowWarning } from './sheet-outfit-issues';
import { BUSY, reserveUnpublishes, revalidateOutfits, settleMissing } from './sheet-outfit-missing';
import { planDiffers, recheckPublish, type OutfitPlan } from './sheet-outfit-plan';
import { createOutfitFromPlan, touchSeen, updateOutfitFromPlan } from './sheet-outfit-write';
import type { SyncStepEnv } from './sheet-sync-steps';

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

export interface ApplyResult {
  counts: Pick<SyncTabCounts, 'create' | 'update' | 'unchanged' | 'skip' | 'error'>;
  issues: SyncRunIssueDto[];
  images: { fetched: number; pending: number };
}

export interface ApplyInput {
  env: SyncStepEnv;
  plans: OutfitPlan[];
  /** Sheet-owned outfits whose row is gone from the tab. */
  missing: OutfitRecord[];
  /** False when a row's code cannot be read: that row may be one of the "missing" outfits. */
  missingMayUnpublish: boolean;
  now: Date;
}

const problemIssue = (problem: FetchProblem<OutfitPlan>, perRun: number, retryHours: number): SyncRunIssueDto => {
  const { row } = problem.entry.group;
  const { label, blocksOutfit } = problem.entry.fetch;
  if (problem.kind === 'postponed') return rowInfo('outfit', row.row, row.key, `Ảnh chờ lượt sau: ${label} (mỗi lượt tải tối đa ${perRun} ảnh)`);
  if (problem.kind === 'cooling') {
    const message = `Chưa tải lại ${label}: lần trước bị lỗi, thử lại sau tối đa ${retryHours} giờ`;
    return blocksOutfit ? rowError('outfit', row.row, row.key, message) : rowInfo('outfit', row.row, row.key, message);
  }
  const message = `Không lấy được ${label}: ${problem.reason}`;
  return blocksOutfit ? rowError('outfit', row.row, row.key, message) : rowWarning('outfit', row.row, row.key, message);
};

export const applyOutfitPlans = async ({ env, plans, missing, missingMayUnpublish, now }: ApplyInput): Promise<ApplyResult> => {
  const { ctx, settings, apply } = env;
  const counts: ApplyResult['counts'] = { create: 0, update: 0, unchanged: 0, skip: 0, error: 0 };
  const issues: SyncRunIssueDto[] = [];
  const budget: FetchBudget = { remaining: settings.maxImageFetchesPerRun, fetched: 0, pending: 0 };
  const usable = plans.filter((plan) => !plan.failed);
  counts.error += plans.length - usable.length;

  const guard = reserveUnpublishes(usable, missing, settings.removedRowAction === 'draft' && missingMayUnpublish, env.unpublishBudget);
  if (guard.issue) issues.push(guard.issue);

  // Images first, for all outfits together, so the order can put never-tried sources ahead of retries.
  const live = usable.filter((plan) => !plan.held);
  const problems = await runFetchQueue(ctx, live.flatMap((plan) => plan.fetches.map((fetch) => ({ fetch, group: plan }))), {
    budget,
    retryMs: settings.imageRetryHours * MS_PER_HOUR,
    now,
    dryRun: !apply,
    beforeEach: env.renew,
  });
  for (const problem of problems) issues.push(problemIssue(problem, settings.maxImageFetchesPerRun, settings.imageRetryHours));
  const failedNew = new Set(problems.filter((problem) => problem.kind !== 'postponed' && problem.entry.fetch.blocksOutfit).map((problem) => problem.entry.group));
  for (const plan of live) recheckPublish(plan);

  const seen: OutfitRecord['_id'][] = [];
  const refs: OutfitPathRef[] = [];
  // Pages already written are revalidated even when a later write throws.
  try {
    for (const plan of usable) {
      const { row, existing } = plan;
      if (!existing) {
        if (plan.unavailable) counts[failedNew.has(plan) ? 'error' : 'skip'] += 1;
        else if (!apply) counts.create += 1;
        else {
          const created = await createOutfitFromPlan(plan, now);
          if (created.status === 'conflict') {
            if (created.permanent) {
              counts.error += 1;
              issues.push(rowError('outfit', row.row, row.key, `Không tạo được outfit ${row.key}: số này đang thuộc outfit khác trên web mà Sheet không quản lý — đổi mã trong Sheet hoặc sửa số của outfit đó trong admin`));
            } else {
              counts.skip += 1;
              issues.push(rowWarning('outfit', row.row, row.key, `Chưa tạo được outfit ${row.key}: đường dẫn vừa bị dùng ở nơi khác, thử lại lượt sau`));
            }
          } else {
            counts.create += 1;
            if (plan.next.status === 'published') refs.push({ slug: created.slug, number: row.number });
          }
        }
        continue;
      }

      if (!plan.held && (apply ? planDiffers(plan) : planDiffers(plan) || plan.fetches.length > 0)) {
        if (apply && (await updateOutfitFromPlan(plan, now)) === 'conflict') {
          counts.skip += 1;
          issues.push(rowInfo('outfit', row.row, row.key, BUSY));
          continue;
        }
        counts.update += 1;
        if (plan.next.status === 'published' || plan.unpublish) refs.push({ slug: existing.slug, number: existing.number });
        continue;
      }
      counts[plan.held === 'invalid' ? 'error' : plan.held ? 'skip' : 'unchanged'] += 1;
      seen.push(existing._id);
    }

    if (apply) {
      await touchSeen(seen, now);
      await pruneFailures(new Date(now.getTime() - settings.syncRunRetentionDays * MS_PER_DAY));
    }
    await settleMissing(env, missing, guard.allowMissing, now, issues, refs);
  } finally {
    if (apply && refs.length > 0) await revalidateOutfits(env, refs);
  }
  return { counts, issues, images: { fetched: budget.fetched, pending: budget.pending } };
};
