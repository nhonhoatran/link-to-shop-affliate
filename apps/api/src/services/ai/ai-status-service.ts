import type { AiStatusDto } from '@under30ss/shared';
import type { AiRuntime } from './ai-job-runtime';
import { loadAiRuntimeSettings } from './ai-settings-service';

export const getAiStatus = async (rt: AiRuntime): Promise<AiStatusDto> => {
  const { settings, apiKey } = await loadAiRuntimeSettings();
  const health = await rt.client?.health();
  const { features } = settings;
  return {
    hasApiKey: Boolean(apiKey),
    workerConfigured: rt.client !== null,
    worker: health ? { codexVersion: health.codexVersion, maxConcurrent: health.maxConcurrent, running: health.running } : null,
    features: {
      content: features.content.enabled,
      imagePrompts: features.imagePrompts.enabled,
      imageCheck: features.imageCheck.enabled,
      posterImport: features.posterImport.enabled,
    },
  };
};
