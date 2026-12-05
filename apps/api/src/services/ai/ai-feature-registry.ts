import type { AiFeature, CreateAiJobInput } from '@under30ss/shared';
import type { AppContext } from '../../lib/app-context';
import type { AiJobRecord } from '../../models/ai-job-model';
import { connectionTestHandler } from './ai-input-connection-test';
import { contentHandler } from './ai-input-content';
import { imageCheckHandler } from './ai-input-image-check';
import { imagePromptsHandler } from './ai-input-image-prompts';
import { posterImportHandler } from './ai-input-poster';

export interface AiFeatureHandler {
  /** Validates the request against the database and returns the non-secret data placed inside the prompt's data fence. */
  buildInput(request: CreateAiJobInput, ctx: AppContext): Promise<unknown>;
  /** S3 keys of the images to send; absent = the job's uploaded attachments. */
  imageKeys?(job: AiJobRecord, ctx: AppContext): Promise<string[]>;
  /** Receives output that already passed AI_OUTPUT_SCHEMAS; returns what is stored as the job result. */
  postProcess(output: unknown, job: AiJobRecord, ctx: AppContext): Promise<{ result: unknown; warnings?: string[] }>;
}

// One line per feature; later phases add theirs here. A feature without a handler cannot be queued yet.
export const AI_FEATURE_HANDLERS: Partial<Record<AiFeature, AiFeatureHandler>> = {
  connectionTest: connectionTestHandler,
  content: contentHandler,
  imagePrompts: imagePromptsHandler,
  imageCheck: imageCheckHandler,
  posterImport: posterImportHandler,
};
