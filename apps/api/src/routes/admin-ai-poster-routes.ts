import { Router } from 'express';
import {
  applyPosterImportResponseSchema,
  applyPosterImportSchema,
  posterImportDetailSchema,
  posterImportListQuerySchema,
  posterImportListSchema,
  savePosterDraftResponseSchema,
  savePosterDraftSchema,
  type ApplyPosterImportInput,
  type SavePosterDraftInput,
} from '@under30ss/shared';
import type { AppContext } from '../lib/app-context';
import { badRequest } from '../lib/app-error';
import { zodIssuesToFields } from '../lib/zod-fields';
import { validateBody } from '../middleware/validate-body-middleware';
import { applyPosterImport } from '../services/ai/ai-poster-apply-service';
import { getPosterImport, listPosterImports, readPosterThumbnail } from '../services/ai/ai-poster-query-service';
import { savePosterDraft } from '../services/ai/ai-poster-review-service';

// Thumbnails are small and requested for every row on each refresh of the list.
const THUMBNAIL_CACHE = 'private, max-age=300';

/** Mounted at /api/admin/ai/poster-imports. Nothing here publishes: the outfit and collection are always created as drafts. */
export const createAdminAiPosterRoutes = (ctx: AppContext): Router => {
  const router = Router();
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/', async (req, res) => {
    const parsed = posterImportListQuerySchema.safeParse(req.query);
    if (!parsed.success) throw badRequest('Bộ lọc không hợp lệ', zodIssuesToFields(parsed.error.issues));
    res.json(posterImportListSchema.parse(await listPosterImports(parsed.data)));
  });

  router.get('/:jobId', async (req, res) => {
    res.json(posterImportDetailSchema.parse(await getPosterImport(String(req.params.jobId))));
  });

  router.get('/:jobId/thumbnail', async (req, res) => {
    const body = await readPosterThumbnail(ctx, String(req.params.jobId));
    res.set({ 'Content-Type': 'image/webp', 'Cache-Control': THUMBNAIL_CACHE, 'X-Content-Type-Options': 'nosniff', 'Content-Length': String(body.length) });
    res.end(body);
  });

  router.put('/:jobId/draft', validateBody(savePosterDraftSchema), async (req, res) => {
    const { revision, draft } = req.body as SavePosterDraftInput;
    res.json(savePosterDraftResponseSchema.parse({ review: await savePosterDraft(String(req.params.jobId), revision, draft) }));
  });

  router.post('/:jobId/apply', validateBody(applyPosterImportSchema), async (req, res) => {
    const { revision } = req.body as ApplyPosterImportInput;
    res.json(applyPosterImportResponseSchema.parse(await applyPosterImport(ctx, String(req.params.jobId), revision)));
  });

  return router;
};
