import { Router } from 'express';
import {
  googleMappingSyncRequestSchema,
  googleProductSyncRequestSchema,
  type GoogleMappingSyncRequest,
} from '@under30ss/shared';
import type { AppContext } from '../lib/app-context';
import { validateBody } from '../middleware/validate-body-middleware';
import { getGoogleSyncStatus, syncMappingFromGoogle, syncProductsFromGoogle } from '../services/google-sheets/google-sheet-sync-service';

/** Mounted at /sheet-import/google: read the Google Sheet directly (read-only) and run the same preview/apply as pasting. */
export const createAdminGoogleSheetSyncRoutes = (ctx: AppContext): Router => {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.json(await getGoogleSyncStatus());
  });

  for (const mode of ['preview', 'apply'] as const) {
    const apply = mode === 'apply';
    router.post(`/products/${mode}`, validateBody(googleProductSyncRequestSchema), async (_req, res) => {
      res.json(await syncProductsFromGoogle(ctx, apply));
    });
    router.post(`/mapping/${mode}`, validateBody(googleMappingSyncRequestSchema), async (req, res) => {
      const { outfitNumber } = req.body as GoogleMappingSyncRequest;
      res.json(await syncMappingFromGoogle(outfitNumber, apply, ctx));
    });
  }

  return router;
};
