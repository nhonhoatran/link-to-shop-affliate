import type { AiFeature, AiJobDto, AiJobListDto, AiStatusDto } from '@under30ss/shared';
import { aiApiUrl } from '@/lib/ai/ai-api-urls';
import { adminGet } from './admin-api';

/** Most recent finished job of one feature for an outfit, e.g. the last image check shown again after a reload. */
export const getLatestDoneAiJob = async (outfitId: string, feature: AiFeature): Promise<AiJobDto | null> => {
  const params = new URLSearchParams({ outfitId, feature, status: 'done', page: '1', pageSize: '1' });
  return (await adminGet<AiJobListDto>(`${aiApiUrl.jobs}?${params}`)).items[0] ?? null;
};

/** Switches only (no worker health round trip), for pages that show AI buttons. */
export const getAdminAiSwitches = (): Promise<AiStatusDto> => adminGet<AiStatusDto>(`${aiApiUrl.status}?health=0`);
