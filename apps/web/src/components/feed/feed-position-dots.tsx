'use client';

import { useEffect, useRef, useState } from 'react';
import { feedSlides, nearestSlide } from './feed-slide-position';
import styles from './outfit-feed.module.css';

// Long collections keep loading; a fixed window still fits the narrowest phone.
const DOT_WINDOW = 7;

/** Shows where the visitor is in a sideways feed. Decorative: swiping, the buttons and the arrow keys do the moving. */
export function FeedPositionDots({ initialCount }: { initialCount: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [{ index, count }, setPosition] = useState({ index: 0, count: initialCount });

  useEffect(() => {
    const scroller = ref.current?.parentElement?.querySelector<HTMLElement>('[data-feed]');
    if (!scroller) return;
    const update = () => {
      const slides = feedSlides(scroller);
      const next = { index: nearestSlide(slides, scroller).index, count: slides.length };
      setPosition((old) => (old.index === next.index && old.count === next.count ? old : next));
    };
    update();
    const growth = typeof MutationObserver === 'undefined' ? null : new MutationObserver(update);
    growth?.observe(scroller, { childList: true });
    scroller.addEventListener('scroll', update, { passive: true });
    return () => {
      growth?.disconnect();
      scroller.removeEventListener('scroll', update);
    };
  }, []);

  const first = Math.max(0, Math.min(index - Math.floor(DOT_WINDOW / 2), count - DOT_WINDOW));
  return (
    <div ref={ref} className={styles.dots} aria-hidden="true" hidden={count < 2}>
      {Array.from({ length: Math.min(count, DOT_WINDOW) }, (_, offset) => (
        <span key={first + offset} className={styles.dot} data-current={first + offset === index ? '' : undefined} />
      ))}
    </div>
  );
}
