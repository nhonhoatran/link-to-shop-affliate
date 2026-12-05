import type { AiJobDto, AiStatusDto } from '@under30ss/shared';

export const OUTFIT_ID = '64b7f0c2a1b2c3d4e5f60718';

export const makeJob = (patch: Partial<AiJobDto> = {}): AiJobDto => ({
  id: '64b7f0c2a1b2c3d4e5f60001',
  feature: 'content',
  status: 'pending',
  outfitId: OUTFIT_ID,
  outfitTitle: 'Áo khoác đi làm',
  model: 'gpt-test',
  promptVersion: 'v1',
  attachmentCount: 0,
  createdBy: 'staff@example.test',
  createdAt: '2026-12-05T03:00:00.000Z',
  startedAt: null,
  finishedAt: null,
  durationMs: null,
  result: null,
  error: null,
  warnings: [],
  retryOf: null,
  queuePosition: 2,
  elapsedMs: null,
  waitReason: null,
  ...patch,
});

export const READY_STATUS: AiStatusDto = {
  hasApiKey: true,
  workerConfigured: true,
  worker: { codexVersion: '0.9.1', maxConcurrent: 1, running: 0 },
  features: { content: true, imagePrompts: true, imageCheck: true, posterImport: true },
  limits: { maxImagesPerJob: 4 },
};
