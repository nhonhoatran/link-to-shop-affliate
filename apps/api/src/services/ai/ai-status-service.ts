import type { AiStatusDto } from '@under30ss/shared';
import type { AiRuntime } from './ai-job-runtime';
import { loadAiRuntimeSettings } from './ai-settings-service';

/** `withHealth: false` skips the worker round trip (up to its timeout) for callers that only need the switches. */
export const getAiStatus = async (rt: AiRuntime, { withHealth = true }: { withHealth?: boolean } = {}): Promise<AiStatusDto> => {
  const { settings, apiKey } = await loadAiRuntimeSettings();
  const health = withHealth ? await rt.client?.health() : undefined;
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
    limits: { maxImagesPerJob: settings.limits.maxImagesPerJob },
  };
};
