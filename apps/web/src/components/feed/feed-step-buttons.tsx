'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FEED_COPY } from '@/components/public/public-copy';
import { EDGE_TOLERANCE_PX, feedSlides, maxScrollOffset, nearestSlide, scrollOffset, scrollToOffset } from './feed-slide-position';
import styles from './outfit-feed.module.css';

const EDITABLE = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]';
const KEY_STEP: Record<string, -1 | 1> = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 };
const SIDEWAYS_KEY_STEP: Record<string, -1 | 1> = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 };
const CHEVRON_PATH = { up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', left: 'M15 6l-6 6 6 6', right: 'M9 6l6 6-6 6' } as const;

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function Chevron({ to }: { to: keyof typeof CHEVRON_PATH }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
      <path
        d={CHEVRON_PATH[to]}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Round previous/next buttons plus arrow and page keys, moving the feed one slide at a time along its own direction. */
export function FeedStepButtons({ sideways = false }: { sideways?: boolean }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  // Unknown until the feed is measured, so a feed of one outfit never flashes the hint.
  const [hint, setHint] = useState<'unknown' | 'show' | 'done'>('unknown');

  const getScroller = useCallback(
    () => rootRef.current?.parentElement?.querySelector<HTMLElement>('[data-feed]') ?? null,
    [],
  );

  const step = useCallback(
    (direction: -1 | 1) => {
      const scroller = getScroller();
      if (!scroller) return;
      const slides = feedSlides(scroller);
      if (slides.length === 0) return;
      const { index: current, offsets } = nearestSlide(slides, scroller);
      const target = current + direction;
      if (target < 0) return;
      scrollToOffset(scroller, offsets[target] ?? maxScrollOffset(scroller), prefersReducedMotion() ? 'auto' : 'smooth');
    },
    [getScroller],
  );

  useEffect(() => {
    const scroller = getScroller();
    if (!scroller) return;
    const update = () => {
      const offset = scrollOffset(scroller);
      const start = offset <= EDGE_TOLERANCE_PX;
      setEdge({ start, end: offset >= maxScrollOffset(scroller) - EDGE_TOLERANCE_PX });
      const hasMore = feedSlides(scroller).length > 1;
      setHint((old) => (old === 'done' || !start ? 'done' : hasMore ? 'show' : 'unknown'));
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const direction = (sideways ? SIDEWAYS_KEY_STEP : KEY_STEP)[event.key];
      if (!direction || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target;
      if (!(target instanceof Element) || target.closest(EDITABLE) || target.closest('dialog')) return;
      if (target !== document.body && !rootRef.current?.parentElement?.contains(target)) return;
      event.preventDefault();
      step(direction);
    };
    update();
    // A loaded batch grows the feed without a scroll event, which would leave the down button disabled.
    const growth = typeof MutationObserver === 'undefined' ? null : new MutationObserver(update);
    growth?.observe(scroller, { childList: true, subtree: true });
    scroller.addEventListener('scroll', update, { passive: true });
    document.addEventListener('keydown', onKeyDown);
    return () => {
      growth?.disconnect();
      scroller.removeEventListener('scroll', update);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [getScroller, step, sideways]);

  return (
    <>
      {hint === 'show' ? (
        <p className={styles.swipeHint}>
          <Chevron to={sideways ? 'left' : 'up'} />
          {sideways ? FEED_COPY.swipeSidewaysHint : FEED_COPY.swipeHint}
        </p>
      ) : null}
      <div ref={rootRef} className={styles.steps}>
        <button type="button" className={styles.step} aria-label={FEED_COPY.previous} disabled={edge.start} onClick={() => step(-1)}>
          <Chevron to={sideways ? 'left' : 'up'} />
        </button>
        <button type="button" className={styles.step} aria-label={FEED_COPY.next} disabled={edge.end} onClick={() => step(1)}>
          <Chevron to={sideways ? 'right' : 'down'} />
        </button>
      </div>
    </>
  );
}
