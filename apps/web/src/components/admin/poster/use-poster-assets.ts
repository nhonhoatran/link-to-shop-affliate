'use client';

import { useEffect, useState } from 'react';
import { MODEL_IMAGE_KEY } from '@/lib/poster/poster-checks';
import { loadPosterAssets, loadPosterFont, type PosterAssets, type PosterAssetSource, type PosterFont } from '@/lib/poster/load-poster-assets';

export type PosterAssetsState =
  | { status: 'loading' }
  | { status: 'ready'; assets: PosterAssets; font: PosterFont };

/** Loads the web font and every image once; failures end up in `assets.failed`, never thrown. */
export function usePosterAssets(source: PosterAssetSource): PosterAssetsState {
  const [state, setState] = useState<PosterAssetsState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadPosterAssets(source), loadPosterFont()])
      .then(([assets, font]) => {
        if (!cancelled) setState({ status: 'ready', assets, font });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'ready', assets: { images: {}, failed: [MODEL_IMAGE_KEY] }, font: { family: 'sans-serif', loaded: false } });
      });
    return () => {
      cancelled = true;
    };
  }, [source]);

  return state;
}
