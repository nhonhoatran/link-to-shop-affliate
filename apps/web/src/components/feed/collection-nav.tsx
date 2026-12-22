'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FEED_COPY } from '@/components/public/public-copy';
import styles from './outfit-feed.module.css';

// Limit the visible controls to fit narrow screens, even after loading more pages.
const DOT_WINDOW = 7;

export function CollectionNav({ initialCount }: { initialCount: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [{ index, count }, setPosition] = useState({ index: 0, count: initialCount });
  const getFeed = useCallback(() => ref.current?.parentElement?.querySelector<HTMLElement>('[data-feed]'), []);
  const goTo = useCallback((target: number) => {
    const feed = getFeed();
    if (!feed) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    feed.scrollTo({ left: target * feed.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
  }, [getFeed]);

  useEffect(() => {
    const feed = getFeed();
    if (!feed) return;
    let length = initialCount;
    const current = () => Math.min(length - 1, Math.round(feed.scrollLeft / (feed.clientWidth || 1)));
    const update = () => {
      const active = current();
      setPosition((old) => old.index === active && old.count === length ? old : { index: active, count: length });
    };
    const growth = new MutationObserver(() => {
      length = feed.querySelectorAll('[data-feed-slide]').length;
      update();
    });
    const keydown = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target;
      if (!(target instanceof Element) || target.closest('input, textarea, select, [contenteditable], dialog')) return;
      if (target !== document.body && !feed.parentElement?.contains(target)) return;
      event.preventDefault();
      goTo(current() + (event.key === 'ArrowRight' ? 1 : -1));
    };
    update();
    growth.observe(feed, { childList: true });
    feed.addEventListener('scroll', update, { passive: true });
    document.addEventListener('keydown', keydown);
    return () => {
      growth.disconnect();
      feed.removeEventListener('scroll', update);
      document.removeEventListener('keydown', keydown);
    };
  }, [getFeed, goTo, initialCount]);

  const first = Math.max(0, Math.min(index - Math.floor(DOT_WINDOW / 2), count - DOT_WINDOW));
  return (
    <div ref={ref} className={styles.carouselNav} hidden={count < 2}>
      <button type="button" aria-label={FEED_COPY.previous} disabled={index === 0} onClick={() => goTo(index - 1)}>
        <ChevronLeft aria-hidden="true" />
      </button>
      {Array.from({ length: Math.min(count, DOT_WINDOW) }, (_, offset) => {
        const target = first + offset;
        return (
          <button
            key={target}
            type="button"
            className={styles.dot}
            aria-label={FEED_COPY.position(target + 1, count)}
            aria-current={target === index ? 'true' : undefined}
            onClick={() => goTo(target)}
          />
        );
      })}
      <button type="button" aria-label={FEED_COPY.next} disabled={index >= count - 1} onClick={() => goTo(index + 1)}>
        <ChevronRight aria-hidden="true" />
      </button>
    </div>
  );
}
