import type { Response } from 'express';
import { notFound } from '../lib/app-error';

export const sendOutfitHtml = (res: Response, html: string | undefined, cacheControl = 'private, no-store') => {
  if (!html) throw notFound('Không tìm thấy bản HTML');
  // Keep the document in an opaque origin even when its URL is opened directly.
  res.set({
    'Content-Security-Policy': [
      "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox",
      "default-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'self'",
      "script-src 'unsafe-inline'", "style-src 'unsafe-inline' https://fonts.googleapis.com",
      "font-src https://fonts.gstatic.com data:", "img-src data:",
    ].join('; '),
    'Cache-Control': cacheControl,
    'X-Robots-Tag': 'noindex',
  });
  res.type('html').send(html);
};
