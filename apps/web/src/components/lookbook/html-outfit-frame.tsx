'use client';

import Image from 'next/image';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { LOOKBOOK_COPY } from './lookbook-copy';
import { announceOutfitDrawn, watchOutfitFrame } from './outfit-frame-loading';
import styles from './lookbook.module.css';

interface HtmlOutfitFrameProps {
  title: string;
  src: string;
  /** Shown at once and kept until the page has drawn, so a visitor never waits on an empty frame. */
  poster?: { url: string; width: number; height: number } | undefined;
  scrolls: boolean;
  preload: boolean;
  /** The next slide: its poster is fetched along with the page instead of waiting for a swipe. */
  eagerPoster?: boolean;
  style: CSSProperties;
}

const READY_NOTICE_MS = 2000;
// One hanging request inside the page, such as a font, delays its load event without end.
const MAX_FRAME_WAIT_MS = 15_000;

export function HtmlOutfitFrame({ title, src, poster, scrolls, preload, eagerPoster = false, style }: HtmlOutfitFrameProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [wanted, setWanted] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [tappedEarly, setTappedEarly] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') {
      setWanted(true);
      return;
    }
    return watchOutfitFrame(root, () => setWanted(true));
  }, []);

  useEffect(() => {
    if (!drawn || !tappedEarly) return;
    const timer = setTimeout(() => setTappedEarly(false), READY_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [drawn, tappedEarly]);

  const showFrame = useCallback(() => {
    setDrawn(true);
    announceOutfitDrawn(rootRef.current);
  }, []);

  useEffect(() => {
    if (!wanted || drawn) return;
    const timer = setTimeout(showFrame, MAX_FRAME_WAIT_MS);
    return () => clearTimeout(timer);
  }, [wanted, drawn, showFrame]);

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
    <div ref={rootRef} className={styles.htmlOutfit} style={style} onClick={drawn ? undefined : () => setTappedEarly(true)}>
      {poster ? (
        <Image
          src={poster.url}
          alt=""
          width={poster.width}
          height={poster.height}
          className={styles.htmlPoster}
          data-outfit-poster
          {...(preload ? { preload: true, fetchPriority: 'high' as const } : { loading: eagerPoster ? ('eager' as const) : ('lazy' as const) })}
        />
      ) : null}
      {wanted ? <iframe {...frame} data-drawn={drawn ? '' : undefined} onLoad={showFrame} /> : null}
      {drawn ? null : <span className={styles.htmlLoading} aria-hidden="true" />}
      {tappedEarly ? (
        <p role="status" className={styles.htmlNotice}>
          {drawn ? LOOKBOOK_COPY.linksReady : LOOKBOOK_COPY.linksLoading}
        </p>
      ) : null}
      <noscript>
        <iframe {...frame} data-drawn="" />
      </noscript>
    </div>
  );
}
