import { Router } from 'express';
import {
  opsStepKeySchema,
  setOpsStepRequestSchema,
  updateOpsContentRequestSchema,
  type SetOpsStepRequest,
  type UpdateOpsContentRequest,
} from '@under30ss/shared';
import type { AppContext } from '../lib/app-context';
import { notFound } from '../lib/app-error';
import { validateBody } from '../middleware/validate-body-middleware';
import { getAdminById } from '../services/admin-user-service';
import { runOutfitLinkCheck } from '../services/outfit-link-check-service';
import { getOutfitOps, replaceOutfitOpsContent, setOutfitOpsStep } from '../services/outfit-ops-service';

const NOT_FOUND = 'Không tìm thấy outfit';

/** Operations progress of one outfit. Admin-only data: never revalidates the public site. */
export const createAdminOutfitOpsRoutes = (ctx: AppContext): Router => {
  const { env } = ctx;
  const router = Router();

  router.get('/:id/ops', async (req, res) => {
    const ops = await getOutfitOps(String(req.params.id), env);
    if (!ops) throw notFound(NOT_FOUND);
    res.json(ops);
  });

  router.put('/:id/ops/steps/:step', validateBody(setOpsStepRequestSchema), async (req, res) => {
    const step = opsStepKeySchema.safeParse(req.params.step);
    if (!step.success) throw notFound('Không tìm thấy bước');
    const admin = await getAdminById(req.session.adminId ?? '');
    const { done } = req.body as SetOpsStepRequest;
    const ops = await setOutfitOpsStep(String(req.params.id), step.data, done, admin?.email ?? 'unknown', env);
    if (!ops) throw notFound(NOT_FOUND);
    res.json(ops);
  });

  router.put('/:id/ops/content', validateBody(updateOpsContentRequestSchema), async (req, res) => {
    const ops = await replaceOutfitOpsContent(String(req.params.id), req.body as UpdateOpsContentRequest, env);
    if (!ops) throw notFound(NOT_FOUND);
    res.json(ops);
  });

  // Opens every affiliate link and the public page (slow: up to ~8 s per link, 4 at a time); never ticks a step.
  router.post('/:id/link-check', async (req, res) => {
    const ops = await runOutfitLinkCheck(String(req.params.id), ctx.env, ctx.io);
    if (!ops) throw notFound(NOT_FOUND);
    res.json(ops);
  });

  return router;
};
