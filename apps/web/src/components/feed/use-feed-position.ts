'use client';

import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { EDGE_TOLERANCE_PX, feedSlides, nearestSlide, scrollOffset, scrollToOffset, slideOffset } from './feed-slide-position';

const HISTORY_KEY = 'feedSlide';
const SETTLE_MS = 120;
const TAKEOVER_EVENTS = ['pointerdown', 'wheel', 'keydown'] as const;

interface SavedSlide {
  slug: string;
  index: number;
}

const readSavedSlide = (): SavedSlide | null => {
  const saved = (window.history.state as Record<string, unknown> | null)?.[HISTORY_KEY] as Partial<SavedSlide> | undefined;
  return typeof saved?.slug === 'string' && typeof saved.index === 'number' ? { slug: saved.slug, index: saved.index } : null;
};

const saveSlide = (scroller: HTMLElement): void => {
  const slides = feedSlides(scroller);
  const { index } = nearestSlide(slides, scroller);
  const slug = slides[index]?.dataset.feedSlide;
  if (!slug || slug === readSavedSlide()?.slug) return;
  // Keeps the router's own fields, so Back and Forward still work.
  window.history.replaceState({ ...(window.history.state as object | null), [HISTORY_KEY]: { slug, index } }, '');
};

interface FeedPositionOptions {
  canLoadMore: boolean;
  batchSize: number;
  loadNext: () => Promise<void>;
}

/**
 * Browsers restore the scroll of the page, not of a scroller inside it, so Back would always open the first outfit.
 * The outfit on screen is kept in the history entry; one from a later batch is reached by loading batches until it shows.
 */
export function useFeedPosition(markerRef: RefObject<HTMLElement | null>, { canLoadMore, batchSize, loadNext }: FeedPositionOptions): void {
  const target = useRef<SavedSlide | null | undefined>(undefined);

  useLayoutEffect(() => {
    if (target.current === undefined) target.current = readSavedSlide();
    const scroller = markerRef.current?.closest<HTMLElement>('[data-feed]');
    if (!target.current || !scroller) return;
    const { slug, index } = target.current;
    const slides = feedSlides(scroller);
    const slide = slides.find((candidate) => candidate.dataset.feedSlide === slug);
    // New outfits push it down a little; past one extra batch it was unpublished, so do not load the whole feed for it.
    const outOfReach = !canLoadMore || slides.length > index + batchSize;
    if (scrollOffset(scroller) > EDGE_TOLERANCE_PX || (!slide && outOfReach)) {
      target.current = null;
    } else if (slide) {
      target.current = null;
      scrollToOffset(scroller, slideOffset(slide, scroller), 'instant');
    } else {
      void loadNext();
    }
  }, [markerRef, canLoadMore, batchSize, loadNext]);

  useEffect(() => {
    const scroller = markerRef.current?.closest<HTMLElement>('[data-feed]');
    if (!scroller) return;
    const { pathname } = window.location;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const save = () => {
      // During a navigation the entry already belongs to the next page while this feed is still there.
      if (!target.current && window.location.pathname === pathname) saveSlide(scroller);
    };
    const takeOver = () => {
      target.current = null;
    };
    const onScroll = () => {
      clearTimeout(timer);
      timer = setTimeout(save, SETTLE_MS);
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    // A link can be tapped before the scroll settles, or after the router rewrote the entry.
    scroller.addEventListener('click', save, { capture: true });
    TAKEOVER_EVENTS.forEach((type) => window.addEventListener(type, takeOver, { passive: true, capture: true }));
    return () => {
      clearTimeout(timer);
      scroller.removeEventListener('scroll', onScroll);
      scroller.removeEventListener('click', save, { capture: true });
      TAKEOVER_EVENTS.forEach((type) => window.removeEventListener(type, takeOver, { capture: true }));
    };
  }, [markerRef]);
}
