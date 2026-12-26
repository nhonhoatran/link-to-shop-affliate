'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import styles from './lookbook.module.css';

interface HtmlOutfitFrameProps {
  title: string;
  src: string;
  /** Shown at once and kept until the page has drawn, so a visitor never waits on an empty frame. */
  poster?: { url: string; width: number; height: number } | undefined;
  scrolls: boolean;
  preload: boolean;
  style: CSSProperties;
}

// Half a screen past the feed reaches the previous and next slide only.
const NEIGHBOUR_MARGIN = '50% 0px';

const afterPageLoad = (run: () => void): (() => void) => {
  if (document.readyState === 'complete') {
    run();
    return () => undefined;
  }
  window.addEventListener('load', run, { once: true });
  return () => window.removeEventListener('load', run);
};

export function HtmlOutfitFrame({ title, src, poster, scrolls, preload, style }: HtmlOutfitFrameProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [wanted, setWanted] = useState(false);
  const [drawn, setDrawn] = useState(false);

  // The files weigh hundreds of kilobytes: the slide on screen loads first, its neighbours once the page has settled.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') {
      setWanted(true);
      return;
    }
    let cancelWait = () => {};
    const load = () => setWanted(true);
    // Touching the edge also counts as intersecting; only a visible part does here.
    const onScreen = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.intersectionRatio > 0)) load();
    }, { threshold: [0, 0.01] });
    const nearby = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      nearby.disconnect();
      cancelWait = afterPageLoad(load);
    }, { root: root.closest('[data-feed]'), rootMargin: NEIGHBOUR_MARGIN });
    onScreen.observe(root);
    nearby.observe(root);
    return () => {
      onScreen.disconnect();
      nearby.disconnect();
      cancelWait();
    };
  }, []);

  const frame = {
    title,
    src,
    className: styles.htmlFrame,
    // Pages that scale themselves to the frame flicker when a scrollbar takes width: it shrinks the page, vanishes, and returns.
    scrolling: scrolls ? 'auto' : 'no',
    sandbox: 'allow-scripts allow-popups allow-popups-to-escape-sandbox',
    referrerPolicy: 'no-referrer',
  } as const;

  return (
    <div ref={rootRef} className={styles.htmlOutfit} style={style}>
      {poster ? (
        <Image
          src={poster.url}
          alt=""
          width={poster.width}
          height={poster.height}
          className={styles.htmlPoster}
          {...(preload ? { preload: true, fetchPriority: 'high' as const } : { loading: 'lazy' as const })}
        />
      ) : null}
      {wanted ? <iframe {...frame} data-drawn={drawn ? '' : undefined} onLoad={() => setDrawn(true)} /> : null}
      <noscript>
        <iframe {...frame} data-drawn="" />
      </noscript>
    </div>
  );
}
