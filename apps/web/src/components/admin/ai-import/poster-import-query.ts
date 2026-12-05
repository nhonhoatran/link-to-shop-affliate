import { posterImportStatusSchema, type PosterImportStatus } from '@under30ss/shared';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import { parsePageParam } from '../collections/collection-list-query';

export interface PosterImportQuery {
  status: PosterImportStatus | undefined;
  page: number;
}

type RawParam = string | string[] | undefined;
const first = (value: RawParam): string => (Array.isArray(value) ? (value[0] ?? '') : (value ?? ''));

/** Lenient: a GET form submits empty params and URLs get edited by hand. */
export const parsePosterImportQuery = (raw: Record<string, RawParam>): PosterImportQuery => {
  const status = posterImportStatusSchema.safeParse(first(raw.status));
  return { status: status.success ? status.data : undefined, page: parsePageParam(raw.page) };
};

export const buildPosterImportHref = (query: PosterImportQuery, page: number): string => {
  const params = new URLSearchParams();
  if (query.status) params.set('status', query.status);
  if (page > 1) params.set('page', String(page));
  const search = params.toString();
  return search ? `${ADMIN_PATHS.aiImport}?${search}` : ADMIN_PATHS.aiImport;
};
