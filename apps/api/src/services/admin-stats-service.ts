import type { AdminMetricsDueItemDto, AdminStatsResponse } from '@under30ss/shared';
import type { Env } from '../config/env-config';
import { addDaysToIsoDate, todayInTimeZone } from '../lib/calendar-date';
import { getAdminStatsRecentCount } from '../lib/runtime-defaults';
import { OutfitModel, type OutfitRecord } from '../models/outfit-model';
import { createMediaUrlResolver, toAdminListItem } from './outfit-mapper';

// Matches an outfit when any of its items still has an empty affiliate link.
const MISSING_AFFILIATE = { 'items.affiliateUrl': '' };

const METRICS_DUE_LIMIT = 20;
// Only what toAdminListItem and the due row read (no items, no other ops data).
const DUE_FIELDS = {
  slug: 1, number: 1, title: 1, status: 1, featured: 1, updatedAt: 1, modelImage: 1, 'ops.stage': 1, 'ops.content.postedAt': 1,
} as const;

/** Posted outfits whose review window has started (post date + AFTER days <= today), oldest post first. */
const listMetricsDue = async (env: Env, now: Date): Promise<AdminMetricsDueItemDto[]> => {
  const today = todayInTimeZone(env.ADMIN_TIME_ZONE, now);
  const dueThreshold = addDaysToIsoDate(today, -env.OPS_METRICS_REVIEW_AFTER_DAYS);
  const overdueThreshold = addDaysToIsoDate(today, -env.OPS_METRICS_REVIEW_OVERDUE_DAYS);
  const records = await OutfitModel.find({
    'ops.stage': 'posted',
    'ops.content.postedAt': { $gt: '', $lte: dueThreshold },
  })
    .select(DUE_FIELDS)
    .sort({ 'ops.content.postedAt': 1, _id: 1 })
    .limit(METRICS_DUE_LIMIT)
    .lean<OutfitRecord[]>();
  const resolveUrl = createMediaUrlResolver(env);
  return records.map((record) => {
    const postedAt = record.ops?.content.postedAt ?? '';
    return {
      ...toAdminListItem(record, resolveUrl),
      postedAt,
      dueOn: addDaysToIsoDate(postedAt, env.OPS_METRICS_REVIEW_AFTER_DAYS),
      overdue: postedAt <= overdueThreshold,
    };
  });
};

export const getAdminStats = async (env: Env, now: Date = new Date()): Promise<AdminStatsResponse> => {
  const [total, published, draft, publishedMissingAffiliate, draftMissingAffiliate, featured, recent, metricsDue] = await Promise.all([
    OutfitModel.countDocuments({}),
    OutfitModel.countDocuments({ status: 'published' }),
    OutfitModel.countDocuments({ status: 'draft' }),
    OutfitModel.countDocuments({ status: 'published', ...MISSING_AFFILIATE }),
    OutfitModel.countDocuments({ status: 'draft', ...MISSING_AFFILIATE }),
    OutfitModel.findOne({ featured: true, status: 'published' }).sort({ updatedAt: -1 }).lean<OutfitRecord>(),
    OutfitModel.find({}).sort({ updatedAt: -1, _id: -1 }).limit(getAdminStatsRecentCount()).lean<OutfitRecord[]>(),
    listMetricsDue(env, now),
  ]);
  const resolveUrl = createMediaUrlResolver(env);
  return {
    counts: { total, published, draft, publishedMissingAffiliate, draftMissingAffiliate },
    featured: featured ? toAdminListItem(featured, resolveUrl) : null,
    recent: recent.map((record) => toAdminListItem(record, resolveUrl)),
    metricsDue,
  };
};
