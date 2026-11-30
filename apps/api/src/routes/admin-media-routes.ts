import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import {
  MEDIA_UPLOAD_FIELD,
  buildMediaUrl,
  mediaFromUrlRequestSchema,
  mediaKindSchema,
  type ImageRef,
  type MediaFromUrlRequest,
  type MediaUploadResponse,
} from '@under30ss/shared';
import type { AppContext } from '../lib/app-context';
import { AppError, badRequest } from '../lib/app-error';
import { validateBody } from '../middleware/validate-body-middleware';
import { storeImage } from '../services/media-service';
import { fetchRemoteImage } from '../services/remote-image-fetch-service';
import { getUploadMaxMb } from '../services/settings-service';

const BYTES_PER_MB = 1024 * 1024;
const NOT_AN_IMAGE = 'Link không trỏ tới ảnh';

const receiveFile = (req: Request, res: Response, maxBytes: number): Promise<void> => {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1, fields: 0 },
  }).single(MEDIA_UPLOAD_FIELD);
  return new Promise((resolve, reject) => upload(req, res, (error) => (error ? reject(error) : resolve())));
};

export const createAdminMediaRoutes = (ctx: AppContext): Router => {
  const router = Router();

  router.post('/', async (req, res) => {
    const kind = mediaKindSchema.safeParse(req.query.kind);
    if (!kind.success) throw badRequest('Loại ảnh không hợp lệ', { kind: 'Must be "model" or "item"' });

    await receiveFile(req, res, (await getUploadMaxMb(ctx.env)) * BYTES_PER_MB);
    if (!req.file) throw badRequest('Chưa chọn tệp ảnh', { file: 'File is required' });

    const image = await storeImage(ctx, kind.data, req.file.buffer);
    const body: MediaUploadResponse = { ...image, url: buildMediaUrl(ctx.env.MEDIA_PUBLIC_BASE_URL, image.key) };
    res.status(201).json(body);
  });

  router.post('/from-url', validateBody(mediaFromUrlRequestSchema), async (req, res) => {
    const { url, kind } = req.body as MediaFromUrlRequest;
    const buffer = await fetchRemoteImage(url, {
      timeoutMs: ctx.env.REMOTE_IMAGE_FETCH_TIMEOUT_MS,
      maxBytes: (await getUploadMaxMb(ctx.env)) * BYTES_PER_MB,
    });
    let image: ImageRef;
    try {
      image = await storeImage(ctx, kind, buffer);
    } catch (error) {
      // Not a usable picture: report on the link field, not on a file the admin never chose.
      if (error instanceof AppError && error.status === 400) throw badRequest(NOT_AN_IMAGE, { url: NOT_AN_IMAGE });
      throw error;
    }
    const body: MediaUploadResponse = { ...image, url: buildMediaUrl(ctx.env.MEDIA_PUBLIC_BASE_URL, image.key) };
    res.status(201).json(body);
  });

  return router;
};
