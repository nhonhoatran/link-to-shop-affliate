import express, { Router, type Express } from 'express';
import helmet from 'helmet';
import { AI_API_PATHS, API_PATHS } from '@under30ss/shared';
import type { AppContext } from './lib/app-context';
import { createJsonOnly } from './middleware/json-only-middleware';
import { createOriginCheck } from './middleware/origin-check-middleware';
import { errorHandler, notFoundHandler } from './middleware/error-handler-middleware';
import { requireAdmin } from './middleware/require-admin-middleware';
import { createSessionMiddleware } from './middleware/session-middleware';
import { createAdminAiRoutes } from './routes/admin-ai-routes';
import { createAdminAiPosterRoutes } from './routes/admin-ai-poster-routes';
import { createAdminAlertsRoutes, createAdminDailyReportRoutes } from './routes/admin-alerts-routes';
import { createAdminAutomationRoutes } from './routes/admin-automation-routes';
import { createAdminCollectionRoutes } from './routes/admin-collection-routes';
import { createAdminGoogleSheetSyncRoutes } from './routes/admin-google-sheet-sync-routes';
import { createAdminHomeRoutes } from './routes/admin-home-routes';
import { createAdminMediaRoutes } from './routes/admin-media-routes';
import { createAdminNewsletterRoutes } from './routes/admin-newsletter-routes';
import { createAdminOutfitOpsRoutes } from './routes/admin-outfit-ops-routes';
import { createAdminOutfitRoutes } from './routes/admin-outfit-routes';
import { createAdminProductRoutes } from './routes/admin-product-routes';
import { createAdminSettingsRoutes } from './routes/admin-settings-routes';
import { createAdminSheetImportRoutes } from './routes/admin-sheet-import-routes';
import { createAdminStatsRoutes } from './routes/admin-stats-routes';
import { createAdminUserRoutes } from './routes/admin-user-routes';
import { createAdminImportTokenRoutes } from './routes/admin-import-token-routes';
import { createImportRoutes } from './routes/import-routes';
import { createAuthRoutes } from './routes/auth-routes';
import { createHealthRoutes } from './routes/health-routes';
import { createPublicCollectionRoutes } from './routes/public-collection-routes';
import { createPublicHomeRoutes } from './routes/public-home-routes';
import { createPublicNewsletterRoutes } from './routes/public-newsletter-routes';
import { createPublicRoutes } from './routes/public-outfit-routes';

// Outfit payloads (<= 30 items) are small; uploads go through multer, not this parser.
const JSON_BODY_LIMIT = '1mb';

/** Requires an open Mongo connection (the session store reuses it). */
export const createApp = (ctx: AppContext): Express => {
  const app = express();
  app.disable('x-powered-by');
  // Behind Caddy in production: needed for secure cookies and correct client IPs.
  if (ctx.env.NODE_ENV === 'production') app.set('trust proxy', 1);

  app.use(helmet());
  app.use(createOriginCheck(ctx.env.ALLOWED_ORIGIN));
  const importUploadPath = /^\/api\/import\/sessions\/[A-Za-z0-9][A-Za-z0-9_-]{0,95}\/media\/[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/;
  app.use(createJsonOnly([API_PATHS.admin.media, AI_API_PATHS.attachments], importUploadPath));
  app.use(express.json({ limit: JSON_BODY_LIMIT }));
  app.use(createSessionMiddleware(ctx.env));

  const admin = Router();
  admin.use(requireAdmin);
  admin.use('/outfits', createAdminOutfitRoutes(ctx));
  // `/:id/ops...` never matches the single-segment outfit routes, so requests fall through to here.
  admin.use('/outfits', createAdminOutfitOpsRoutes(ctx));
  admin.use('/products', createAdminProductRoutes(ctx));
  admin.use('/sheet-import/google', createAdminGoogleSheetSyncRoutes(ctx));
  admin.use('/sheet-import', createAdminSheetImportRoutes(ctx));
  admin.use('/collections', createAdminCollectionRoutes(ctx));
  admin.use('/home', createAdminHomeRoutes(ctx));
  admin.use('/stats', createAdminStatsRoutes(ctx));
  admin.use('/settings', createAdminSettingsRoutes(ctx));
  admin.use('/admins', createAdminUserRoutes());
  admin.use('/media', createAdminMediaRoutes(ctx));
  admin.use('/newsletter', createAdminNewsletterRoutes(ctx));
  admin.use('/import-tokens', createAdminImportTokenRoutes(ctx));
  admin.use('/automation', createAdminAutomationRoutes(ctx));
  admin.use('/alerts', createAdminAlertsRoutes(ctx));
  admin.use('/daily-reports', createAdminDailyReportRoutes(ctx));
  admin.use('/ai/poster-imports', createAdminAiPosterRoutes(ctx));
  admin.use('/ai', createAdminAiRoutes(ctx));

  const api = Router();
  api.use('/health', createHealthRoutes());
  api.use('/auth', createAuthRoutes(ctx.env));
  api.use('/import', createImportRoutes(ctx));
  api.use('/public', createPublicRoutes(ctx));
  api.use('/public', createPublicCollectionRoutes(ctx));
  api.use('/public', createPublicHomeRoutes(ctx));
  api.use('/public', createPublicNewsletterRoutes());
  api.use('/admin', admin);

  app.use('/api', api);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};
