import sharp from 'sharp';
import { expect } from 'vitest';
import { POSTER_IMPORT_API_PATHS, posterImportDetailSchema, type DesktopDraft, type PosterImportDetailDto } from '@under30ss/shared';
import { AiAttachmentModel } from '../../src/models/ai-attachment-model';
import { AiJobModel } from '../../src/models/ai-job-model';
import { AiPosterReviewModel } from '../../src/models/ai-poster-review-model';
import { CollectionModel } from '../../src/models/collection-model';
import { ImportMediaModel } from '../../src/models/import-media-model';
import { ImportOperationModel } from '../../src/models/import-operation-model';
import { ImportSessionModel } from '../../src/models/import-session-model';
import { OutfitModel } from '../../src/models/outfit-model';
import { PROVIDER_KEY, type AiTestKit } from './ai-job-test-kit';

export const makePoster = (): Promise<Buffer> =>
  sharp({ create: { width: 300, height: 600, channels: 3, background: '#a0b0c0' } }).png().toBuffer();

export const posterAnalysis = () => ({
  version: 'poster-analysis.v1', status: 'ready', title: 'Look thu dong', description: 'Phoi do am ap',
  modelCrop: { x: 30, y: 5, width: 40, height: 90 },
  items: [
    { id: 'a1', name: 'Ao khoac', subtitle: 'Mau be', description: 'Ao khoac day', side: 'left', order: 0, crop: { x: 2, y: 10, width: 25, height: 20 }, sourceAnchor: { x: 45, y: 30 }, reviewReasons: [] },
    { id: 'b1', name: 'Giay', subtitle: null, description: null, side: 'right', order: 0, crop: { x: 75, y: 70, width: 20, height: 20 }, sourceAnchor: null, reviewReasons: [] },
  ],
  reviewReasons: ['Kiem tra mau ao'],
});

/** Resets worker, settings and every collection the poster flow writes to; call from beforeEach. */
export const resetPosterData = async (kit: AiTestKit): Promise<void> => {
  Object.assign(kit.worker, { earlyReject: null, delayMs: 0, requests: [] });
  kit.worker.reply = () => ({ status: 200, body: { ok: true, durationMs: 1, output: posterAnalysis() } });
  await kit.saveAi({ provider: { apiKey: PROVIDER_KEY } });
  await Promise.all([
    AiJobModel.deleteMany({}), AiPosterReviewModel.deleteMany({}), AiAttachmentModel.deleteMany({}), OutfitModel.deleteMany({}),
    CollectionModel.deleteMany({}), ImportSessionModel.deleteMany({}), ImportOperationModel.deleteMany({}), ImportMediaModel.deleteMany({}),
  ]);
};

export const posterHelpers = (kit: AiTestKit, poster: Buffer) => ({
  analyse: async (filename = 'poster-1.png') => {
    const attachment = (await kit.upload(poster, filename)).body;
    const job = await kit.createJob({ feature: 'posterImport', attachmentIds: [attachment.id] });
    await kit.waitStatus(job.id, 'done');
    return { jobId: job.id, attachmentId: attachment.id };
  },
  detail: async (jobId: string): Promise<PosterImportDetailDto> => {
    const response = await kit.api.get(POSTER_IMPORT_API_PATHS.byJob(jobId));
    expect(response.status).toBe(200);
    return posterImportDetailSchema.parse(response.body);
  },
  save: (jobId: string, revision: number, draft: DesktopDraft) => kit.api.put(POSTER_IMPORT_API_PATHS.draft(jobId), { revision, draft }),
  apply: (jobId: string, revision: number) => kit.api.post(POSTER_IMPORT_API_PATHS.apply(jobId), { revision }),
});
