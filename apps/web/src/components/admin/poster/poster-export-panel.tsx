'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { canvasToPngBlob, downloadBlob, EXPORT_FAILED_MESSAGE, PosterExportError } from '@/lib/poster/export-poster-png';
import { drawPoster, type PosterCardContent } from '@/lib/poster/draw-poster';
import { runPosterChecks, type PosterCheckItem } from '@/lib/poster/poster-checks';
import { POSTER_HEIGHT, POSTER_WIDTH } from '@/lib/poster/poster-constants';
import { posterFileName } from '@/lib/poster/poster-file-name';
import adminStyles from '../admin.module.css';
import formStyles from '../admin-form.module.css';
import { AdminPanel } from '../admin-panel';
import { FormError } from '../field-error';
import { StatusMessage } from '../save-status-text';
import { SettingsCheckboxField } from '../settings/settings-checkbox-field';
import { PosterChecksList } from './poster-checks-list';
import {
  POSTER_CHECKS_TITLE,
  POSTER_DISABLED_REASONS,
  POSTER_DOWNLOAD_LABEL,
  POSTER_DOWNLOADING_LABEL,
  POSTER_FLASH_CONFIRM_HINT,
  POSTER_FLASH_CONFIRM_LABEL,
  POSTER_FONT_NOTE,
  POSTER_LOADING_IMAGES,
  POSTER_PREVIEW_LABEL,
  POSTER_PREVIEW_TITLE,
  posterDownloaded,
} from './poster-copy';
import styles from './poster.module.css';
import { usePosterAssets } from './use-poster-assets';

export interface PosterOutfit {
  slug: string;
  number?: number | undefined;
  status: 'draft' | 'published';
  showArrows: boolean;
  modelImage: { url: string; width: number; height: number };
  items: (PosterCheckItem & { subtitle?: string | undefined; image: { url: string } })[];
}

const DOWNLOAD_REASON_ID = 'poster-download-reason';


export function PosterExportPanel({ outfit }: { outfit: PosterOutfit }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const source = useMemo(
    () => ({
      modelImageUrl: outfit.modelImage.url,
      items: outfit.items.filter((item) => !item.hidden).map((item) => ({ id: item.id, imageUrl: item.image.url })),
    }),
    [outfit],
  );
  const loaded = usePosterAssets(source);
  const [flashConfirmed, setFlashConfirmed] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportedName, setExportedName] = useState('');

  // The crop is computed from the size the browser decoded; the stored size is the fallback until it is known.
  const decoded = loaded.status === 'ready' ? loaded.assets.model : undefined;
  const modelImage = useMemo(
    () => (decoded && decoded.width > 0 && decoded.height > 0 ? { width: decoded.width, height: decoded.height } : outfit.modelImage),
    [decoded, outfit.modelImage],
  );

  const result = useMemo(
    () =>
      runPosterChecks({
        status: outfit.status,
        modelImage,
        items: outfit.items,
        failedImages: loaded.status === 'ready' ? loaded.assets.failed : [],
      }),
    [outfit, loaded, modelImage],
  );

  useEffect(() => {
    if (loaded.status !== 'ready') return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const content: Record<string, PosterCardContent> = {};
    for (const item of outfit.items) {
      if (!item.hidden) content[item.id] = { name: item.name, subtitle: item.subtitle, price: item.price };
    }
    drawPoster(ctx, {
      layout: result.layout,
      model: loaded.assets.model,
      content,
      images: loaded.assets.images,
      showArrows: outfit.showArrows,
      fontFamily: loaded.font.family,
    });
  }, [loaded, result, outfit.items, outfit.showArrows]);

  const ready = loaded.status === 'ready';
  const needsFlashConfirm = result.hasFlashSale && !flashConfirmed;
  const canDownload = ready && !result.blocked && !needsFlashConfirm && !exporting;

  // The reason is shown once the checks are known; while images load the status line says why.
  const disabledReason =
    exporting || !ready
      ? undefined
      : result.blocked
        ? POSTER_DISABLED_REASONS.blocked
        : needsFlashConfirm
          ? POSTER_DISABLED_REASONS.flashUnconfirmed
          : undefined;

  const download = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setExporting(true);
    setExportError(null);
    setExportedName('');
    try {
      const blob = await canvasToPngBlob(canvas);
      const name = posterFileName(outfit);
      downloadBlob(blob, name);
      setExportedName(name);
    } catch (error) {
      setExportError(error instanceof PosterExportError ? error.message : EXPORT_FAILED_MESSAGE);
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <AdminPanel id="poster-preview" title={POSTER_PREVIEW_TITLE}>
        {ready && !loaded.font.loaded ? <FormError tone="warning" message={POSTER_FONT_NOTE} /> : null}
        <canvas ref={canvasRef} width={POSTER_WIDTH} height={POSTER_HEIGHT} className={styles.canvas} role="img" aria-label={POSTER_PREVIEW_LABEL} />
      </AdminPanel>
      <AdminPanel id="poster-checks" title={POSTER_CHECKS_TITLE}>
        <StatusMessage>{ready ? '' : POSTER_LOADING_IMAGES}</StatusMessage>
        {ready ? <PosterChecksList checks={result.checks} /> : null}
        {result.hasFlashSale ? (
          <SettingsCheckboxField
            id="poster-flash-sale"
            label={POSTER_FLASH_CONFIRM_LABEL}
            hint={POSTER_FLASH_CONFIRM_HINT}
            checked={flashConfirmed}
            onChange={setFlashConfirmed}
          />
        ) : null}
        <FormError message={exportError} />
        <div className={formStyles.formActions}>
          <StatusMessage>{exportedName ? posterDownloaded(exportedName) : ''}</StatusMessage>
          {disabledReason ? (
            <span id={DOWNLOAD_REASON_ID} className={adminStyles.hint}>
              {disabledReason}
            </span>
          ) : null}
          <button
            type="button"
            className={`${adminStyles.btn} ${adminStyles.btnPrimary}`}
            disabled={!canDownload}
            aria-describedby={disabledReason ? DOWNLOAD_REASON_ID : undefined}
            onClick={() => void download()}
          >
            {exporting ? POSTER_DOWNLOADING_LABEL : POSTER_DOWNLOAD_LABEL}
          </button>
        </div>
      </AdminPanel>
    </>
  );
}
