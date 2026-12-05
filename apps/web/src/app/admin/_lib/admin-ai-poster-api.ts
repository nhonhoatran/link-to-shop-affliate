import { POSTER_IMPORT_API_PATHS, type PosterImportDetailDto, type PosterImportListDto, type PosterImportStatus } from '@under30ss/shared';
import { adminGet } from './admin-api';

export interface AdminPosterImportsParams {
  status?: PosterImportStatus | undefined;
  page: number;
}

export const getAdminPosterImports = ({ status, page }: AdminPosterImportsParams): Promise<PosterImportListDto> => {
  const params = new URLSearchParams({ page: String(page) });
  if (status) params.set('status', status);
  return adminGet<PosterImportListDto>(`${POSTER_IMPORT_API_PATHS.list}?${params}`);
};

export const getAdminPosterImport = (jobId: string): Promise<PosterImportDetailDto> =>
  adminGet<PosterImportDetailDto>(POSTER_IMPORT_API_PATHS.byJob(jobId));
