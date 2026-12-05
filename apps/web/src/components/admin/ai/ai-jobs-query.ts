import { aiFeatureSchema, aiJobStatusSchema, type AiFeature, type AiJobStatus } from '@under30ss/shared';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import { parsePageParam } from '../collections/collection-list-query';

export interface AiJobsQuery {
  feature: AiFeature | undefined;
  status: AiJobStatus | undefined;
  page: number;
}

type RawParam = string | string[] | undefined;
const first = (value: RawParam): string => (Array.isArray(value) ? (value[0] ?? '') : (value ?? ''));

/** Lenient: a GET form submits empty params and URLs get edited by hand. */
export const parseAiJobsQuery = (raw: Record<string, RawParam>): AiJobsQuery => {
  const feature = aiFeatureSchema.safeParse(first(raw.feature));
  const status = aiJobStatusSchema.safeParse(first(raw.status));
  return {
    feature: feature.success ? feature.data : undefined,
    status: status.success ? status.data : undefined,
    page: parsePageParam(raw.page),
  };
};

export const buildAiJobsHref = (query: AiJobsQuery, page: number): string => {
  const params = new URLSearchParams();
  if (query.feature) params.set('feature', query.feature);
  if (query.status) params.set('status', query.status);
  if (page > 1) params.set('page', String(page));
  const search = params.toString();
  return search ? `${ADMIN_PATHS.aiJobs}?${search}` : ADMIN_PATHS.aiJobs;
};
