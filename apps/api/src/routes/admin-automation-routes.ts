import { Router } from 'express';
import { runSheetSyncRequestSchema, syncRunDetailQuerySchema, type RunSheetSyncRequest } from '@under30ss/shared';
import type { AppContext } from '../lib/app-context';
import { notFound } from '../lib/app-error';
import { validateBody } from '../middleware/validate-body-middleware';
import { startDailyRunFromAdmin, startSheetSyncFromAdmin } from '../services/automation/automation-manual-run-service';
import { getAutomationStatus, getSyncRun, listSyncRuns, parseSyncRunListQuery } from '../services/automation/automation-status-service';

/** Mounted at /automation. Run starts answer 202 at once; the page follows progress through `status.running`. */
export const createAdminAutomationRoutes = (ctx: AppContext): Router => {
  const router = Router();
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/status', async (_req, res) => {
    res.json(await getAutomationStatus());
  });

  router.post('/sync-runs', validateBody(runSheetSyncRequestSchema), async (req, res) => {
    const { apply } = req.body as RunSheetSyncRequest;
    res.status(202).json(await startSheetSyncFromAdmin(apply, ctx));
  });

  router.post('/daily-runs', async (_req, res) => {
    res.status(202).json(await startDailyRunFromAdmin(ctx));
  });

  router.get('/sync-runs', async (req, res) => {
    res.json(await listSyncRuns(parseSyncRunListQuery(req.query), ctx.env));
  });

  router.get('/sync-runs/:id', async (req, res) => {
    const run = await getSyncRun(String(req.params.id), syncRunDetailQuerySchema.parse(req.query));
    if (!run) throw notFound('Không tìm thấy lượt chạy');
    res.json(run);
  });

  return router;
};
