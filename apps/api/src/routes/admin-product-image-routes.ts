import { Router, type RequestHandler } from 'express';
import { connectDriveRequestSchema, type ConnectDriveRequest, type DriveConnectResult, type LatestProductImageRunResponse } from '@under30ss/shared';
import type { AppContext } from '../lib/app-context';
import { conflict } from '../lib/app-error';
import { validateBody } from '../middleware/validate-body-middleware';
import { adminExists, getAdminById } from '../services/admin-user-service';
import { errorTag } from '../services/automation/automation-lifecycle';
import { beginDriveConnect, disconnectDrive, finishDriveConnect, getDriveConnection } from '../services/product-images/product-image-drive-connection';
import { getLatestProductImageRun, isProductImageRunActive, startProductImageRun } from '../services/product-images/product-image-run-service';

const text = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);

/**
 * Google sends the browser here, so every outcome leads to a page, never to JSON: it is mounted ahead of the admin guard
 * and checks the session itself. Errors are handled here to keep the sign-in code in the URL out of the log.
 */
export const createDriveCallbackHandler = (ctx: AppContext): RequestHandler => async (req, res) => {
  res.set('Cache-Control', 'no-store');
  let result: DriveConnectResult = 'failed';
  try {
    const { adminId, driveConnectState: expected } = req.session;
    if (!adminId || !(await adminExists(adminId))) {
      res.redirect(303, '/admin/login');
      return;
    }
    delete req.session.driveConnectState;
    const { code, state, error, picked_file_ids: picked } = req.query;
    result = await finishDriveConnect(ctx, { code: text(code), state: text(state), error: text(error), pickedFileIds: text(picked) }, expected);
  } catch (error) {
    console.error('[product-images] Drive callback failed:', errorTag(error));
  }
  res.redirect(303, `/admin/settings?tab=google&drive=${result}#settings-drive-title`);
};

/** Mounted at /product-images. */
export const createAdminProductImageRoutes = (ctx: AppContext): Router => {
  const router = Router();
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/drive', async (_req, res) => {
    res.json(await getDriveConnection(ctx));
  });

  router.post('/drive/connect', validateBody(connectDriveRequestSchema), async (req, res) => {
    if (await isProductImageRunActive()) throw conflict('Đang lưu ảnh lên Drive, chờ xong rồi đổi kết nối');
    const { url, state } = await beginDriveConnect(ctx, req.body as ConnectDriveRequest);
    req.session.driveConnectState = state;
    res.json({ url });
  });

  router.delete('/drive', async (_req, res) => {
    if (await isProductImageRunActive()) throw conflict('Đang lưu ảnh lên Drive, chờ xong rồi ngắt kết nối');
    res.json(await disconnectDrive(ctx));
  });

  router.post('/runs', async (req, res) => {
    const admin = await getAdminById(req.session.adminId!);
    res.status(202).json(await startProductImageRun(ctx, admin?.email));
  });

  router.get('/runs/latest', async (_req, res) => {
    const body: LatestProductImageRunResponse = { run: await getLatestProductImageRun() };
    res.json(body);
  });

  return router;
};
