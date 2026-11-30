import { POSTER_HEIGHT, POSTER_WIDTH } from './poster-constants';

/** `under30ss-15-1080x1920.png`: the outfit number when it has one, otherwise the slug. */
export const posterFileName = (outfit: { number?: number | undefined; slug: string }): string =>
  `under30ss-${outfit.number ?? outfit.slug}-${POSTER_WIDTH}x${POSTER_HEIGHT}.png`;
