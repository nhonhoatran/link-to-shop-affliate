import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import {
  MEDIA_UPLOAD_FIELD,
  aiAttachmentDtoSchema,
  aiJobDtoSchema,
  aiJobListQuerySchema,
  aiJobListSchema,
  aiStatusSchema,
  createAiJobSchema,
  type CreateAiJobInput,
} from '@under30ss/shared';
import type { AppContext } from '../lib/app-context';
import { badRequest, unauthorized } from '../lib/app-error';
import { zodIssuesToFields } from '../lib/zod-fields';
import { validateBody } from '../middleware/validate-body-middleware';
import { getAdminById } from '../services/admin-user-service';
import { readAiAttachmentContent, storeAiAttachment } from '../services/ai/ai-attachment-service';
import { cancelAiJob, createAiJob, getAiJob, listAiJobs, retryAiJob, type AiActor } from '../services/ai/ai-job-service';
import { getAiRuntime } from '../services/ai/ai-job-runtime';
import { getAiStatus } from '../services/ai/ai-status-service';
import { getUploadMaxMb } from '../services/settings-service';

const BYTES_PER_MB = 1024 * 1024;

const receiveFile = (req: Request, res: Response, maxBytes: number): Promise<void> => {
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: maxBytes, files: 1, fields: 0 } }).single(MEDIA_UPLOAD_FIELD);
  return new Promise((resolve, reject) => upload(req, res, (error) => (error ? reject(error) : resolve())));
};

const actorOf = async (req: Request): Promise<AiActor> => {
  const admin = req.session.adminId ? await getAdminById(req.session.adminId) : null;
  if (!admin) throw unauthorized();
  return { id: admin.id, email: admin.email };
};

export const createAdminAiRoutes = (ctx: AppContext): Router => {
  const router = Router();
  const runtime = getAiRuntime(ctx);
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/status', async (req, res) => {
    res.json(aiStatusSchema.parse(await getAiStatus(runtime, { withHealth: req.query.health !== '0' })));
  });

  router.post('/attachments', async (req, res) => {
    await receiveFile(req, res, (await getUploadMaxMb(ctx.env)) * BYTES_PER_MB);
    if (!req.file) throw badRequest('Chưa chọn tệp ảnh', { file: 'File is required' });
    const actor = await actorOf(req);
    res.status(201).json(aiAttachmentDtoSchema.parse(await storeAiAttachment(ctx, actor.id, req.file)));
  });

  router.get('/attachments/:id/content', async (req, res) => {
    const { mime, body } = await readAiAttachmentContent(ctx, String(req.params.id));
    res.set({ 'Content-Type': mime, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Length': String(body.length) });
    res.end(body);
  });

  router.post('/jobs', validateBody(createAiJobSchema), async (req, res) => {
    const job = await createAiJob(runtime, await actorOf(req), req.body as CreateAiJobInput);
    res.status(201).json({ job: aiJobDtoSchema.parse(job) });
  });

  router.get('/jobs', async (req, res) => {
    const parsed = aiJobListQuerySchema.safeParse(req.query);
    if (!parsed.success) throw badRequest('Bộ lọc không hợp lệ', zodIssuesToFields(parsed.error.issues));
    res.json(aiJobListSchema.parse(await listAiJobs(parsed.data)));
  });

  router.get('/jobs/:id', async (req, res) => {
    res.json(aiJobDtoSchema.parse(await getAiJob(String(req.params.id))));
  });

  router.post('/jobs/:id/cancel', async (req, res) => {
    res.json(aiJobDtoSchema.parse(await cancelAiJob(runtime, String(req.params.id))));
  });

  router.post('/jobs/:id/retry', async (req, res) => {
    res.status(201).json(aiJobDtoSchema.parse(await retryAiJob(runtime, await actorOf(req), String(req.params.id))));
  });

  return router;
};
