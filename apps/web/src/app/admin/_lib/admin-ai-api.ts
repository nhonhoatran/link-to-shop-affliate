import type { AiFeature, AiJobListDto, AiJobStatus, AiStatusDto } from '@under30ss/shared';
import { aiApiUrl } from '@/lib/ai/ai-api-urls';
import { adminGet } from './admin-api';

export interface AdminAiJobsParams {
  feature?: AiFeature | undefined;
  status?: AiJobStatus | undefined;
  page: number;
}

export const getAdminAiJobs = ({ feature, status, page }: AdminAiJobsParams): Promise<AiJobListDto> => {
  const params = new URLSearchParams({ page: String(page) });
  if (feature) params.set('feature', feature);
  if (status) params.set('status', status);
  return adminGet<AiJobListDto>(`${aiApiUrl.jobs}?${params}`);
};

export const getAdminAiStatus = (): Promise<AiStatusDto> => adminGet<AiStatusDto>(aiApiUrl.status);
