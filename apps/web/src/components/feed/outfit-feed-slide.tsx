import type { CSSProperties } from 'react';
import type { PublicOutfitDto } from '@under30ss/shared';
import { LookbookLayout } from '@/components/lookbook';
import { FeedActionRail } from './feed-action-rail';
import { FeedPostCaption } from './feed-post-caption';
import styles from './outfit-feed.module.css';
import postStyles from './feed-post.module.css';

interface OutfitFeedSlideProps {
  outfit: PublicOutfitDto;
  /** Only the first slide on screen; the rest load lazily. */
  preload?: boolean;
  /** The slide a first swipe leads to. */
  eagerPoster?: boolean;
}

/** One outfit as a full-screen post showing its lookbook. */
export function OutfitFeedSlide({ outfit, preload = false, eagerPoster = false }: OutfitFeedSlideProps) {
  const ratio = outfit.hasHtml ? outfit.htmlAspectRatio : undefined;
  return (
    <article className={styles.slide} data-feed-slide={outfit.slug}>
      <div
        className={postStyles.post}
        data-html={outfit.hasHtml ? '' : undefined}
        style={ratio ? ({ '--feed-post-ratio': ratio } as CSSProperties) : undefined}
      >
        <div className={postStyles.photo}>
          <div className={postStyles.fitArea}>
            <LookbookLayout outfit={outfit} headingLevel="h2" preload={preload} eagerPoster={eagerPoster} fill />
          </div>
        </div>
        <FeedPostCaption outfit={outfit} />
        <FeedActionRail outfit={outfit} />
      </div>
    </article>
  );
}

export function OutfitFeedSlides({ outfits, preloadFirst = false }: { outfits: readonly PublicOutfitDto[]; preloadFirst?: boolean }) {
  return (
    <>
      {outfits.map((outfit, index) => (
        <OutfitFeedSlide key={outfit.slug} outfit={outfit} preload={preloadFirst && index === 0} eagerPoster={preloadFirst && index === 1} />
      ))}
    </>
  );
}
