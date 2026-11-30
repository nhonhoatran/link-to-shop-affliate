import type { AdminOutfitListItemDto } from './api-contract';

export interface AdminStatsCounts {
  total: number;
  published: number;
  draft: number;
  publishedMissingAffiliate: number;
  draftMissingAffiliate: number;
}

/** A posted outfit whose metrics are due for review (SOP step 6: after 3–5 days). */
export interface AdminMetricsDueItemDto extends AdminOutfitListItemDto {
  /** Post date, YYYY-MM-DD. */
  postedAt: string;
  /** First day of the review window, YYYY-MM-DD. */
  dueOn: string;
  /** True once the end of the review window has passed. */
  overdue: boolean;
}

export interface AdminStatsResponse {
  counts: AdminStatsCounts;
  featured: AdminOutfitListItemDto | null;
  recent: AdminOutfitListItemDto[];
  /** Oldest post first. */
  metricsDue: AdminMetricsDueItemDto[];
}
