import { Router } from 'express';
import {
  googleMappingSyncRequestSchema,
  googleProductSyncRequestSchema,
  type GoogleMappingSyncRequest,
} from '@under30ss/shared';
import type { AppContext } from '../lib/app-context';
import { validateBody } from '../middleware/validate-body-middleware';
import {
  createGoogleSheetsProvider,
  getGoogleSyncStatus,
  syncMappingFromGoogle,
  syncProductsFromGoogle,
} from '../services/google-sheets/google-sheet-sync-service';

/** Mounted at /sheet-import/google: read the Google Sheet directly (read-only) and run the same preview/apply as pasting. */
export const createAdminGoogleSheetSyncRoutes = (ctx: AppContext): Router => {
  const router = Router();
  const client = createGoogleSheetsProvider(ctx);

  router.get('/', (_req, res) => {
    res.json(getGoogleSyncStatus(ctx.env));
  });

  for (const mode of ['preview', 'apply'] as const) {
    const apply = mode === 'apply';
    router.post(`/products/${mode}`, validateBody(googleProductSyncRequestSchema), async (_req, res) => {
      res.json(await syncProductsFromGoogle(client(), ctx.env, apply, ctx.revalidate));
    });
    router.post(`/mapping/${mode}`, validateBody(googleMappingSyncRequestSchema), async (req, res) => {
      const { outfitNumber } = req.body as GoogleMappingSyncRequest;
      res.json(await syncMappingFromGoogle(client(), outfitNumber, apply, ctx));
    });
  }

  return router;
};
