import type { AiFeature, AiJobDto, AiJobListDto, AiJobStatus, AiStatusDto } from '@under30ss/shared';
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

/** Most recent finished job of one feature for an outfit, e.g. the last image check shown again after a reload. */
export const getLatestDoneAiJob = async (outfitId: string, feature: AiFeature): Promise<AiJobDto | null> => {
  const params = new URLSearchParams({ outfitId, feature, status: 'done', page: '1', pageSize: '1' });
  return (await adminGet<AiJobListDto>(`${aiApiUrl.jobs}?${params}`)).items[0] ?? null;
};

/** Switches only (no worker health round trip), for pages that show AI buttons. */
export const getAdminAiSwitches = (): Promise<AiStatusDto> => adminGet<AiStatusDto>(`${aiApiUrl.status}?health=0`);
