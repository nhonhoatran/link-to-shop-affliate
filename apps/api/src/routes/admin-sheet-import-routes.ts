import { Router } from 'express';
import {
  mappingSheetImportRequestSchema,
  productSheetImportRequestSchema,
  type MappingSheetImportRequest,
  type ProductSheetImportRequest,
} from '@under30ss/shared';
import type { AppContext } from '../lib/app-context';
import { validateBody } from '../middleware/validate-body-middleware';
import { importMappingSheet } from '../services/sheet-import/mapping-sheet-import-service';
import { importProductSheet } from '../services/sheet-import/product-sheet-import-service';

/** Google Sheet import: preview (no writes) and apply for the product tab and the outfit mapping tab. */
export const createAdminSheetImportRoutes = (ctx: AppContext): Router => {
  const router = Router();

  for (const mode of ['preview', 'apply'] as const) {
    const apply = mode === 'apply';
    router.post(`/products/${mode}`, validateBody(productSheetImportRequestSchema), async (req, res) => {
      const { text } = req.body as ProductSheetImportRequest;
      res.json(await importProductSheet(text, apply, ctx.revalidate));
    });
    router.post(`/mapping/${mode}`, validateBody(mappingSheetImportRequestSchema), async (req, res) => {
      const { text, outfitNumber } = req.body as MappingSheetImportRequest;
      res.json(await importMappingSheet(text, outfitNumber, apply, ctx));
    });
  }

  return router;
};
