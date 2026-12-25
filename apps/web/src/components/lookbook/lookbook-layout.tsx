import { apiUrl, compareOutfitItems, type PublicOutfitDto } from '@under30ss/shared';
import { LookbookInteractions } from './lookbook-interactions';
import { LookbookItemColumn } from './lookbook-item-column';
import { LookbookModelFigure } from './lookbook-model-figure';
import fillStyles from './lookbook-fill.module.css';
import styles from './lookbook.module.css';

export interface LookbookLayoutProps {
  outfit: PublicOutfitDto;
  headingLevel?: 'h1' | 'h2';
  preload?: boolean;
  /** Fill a fixed-height parent (feed slide) instead of growing with the width. */
  fill?: boolean;
  adminPreview?: boolean;
}

export function LookbookLayout({ outfit, headingLevel = 'h1', preload = true, fill = false, adminPreview = false }: LookbookLayoutProps) {
  const Title = headingLevel;
  if (outfit.hasHtml) {
    const aspectRatio = outfit.htmlAspectRatio;
    const size = aspectRatio
      ? { aspectRatio, height: 'auto', maxWidth: fill ? 'calc(100cqh * ' + aspectRatio + ')' : undefined }
      : { height: fill ? '100%' : '100svh' };
    return (
      <>
        <Title className={styles.title}>{outfit.title}</Title>
        <iframe
          title={outfit.title}
          src={(adminPreview ? apiUrl.adminOutfit(outfit.id) : apiUrl.publicOutfit(outfit.slug)) + '/html'}
          className={styles.htmlOutfit}
          // Pages that scale themselves to the frame flicker when a scrollbar takes width: it shrinks the page, vanishes, and returns.
          scrolling={aspectRatio && !outfit.htmlScrolls ? 'no' : 'auto'}
          loading={preload ? 'eager' : 'lazy'}
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
          referrerPolicy="no-referrer"
          style={size}
        />
      </>
    );
  }
  const itemHeading = headingLevel === 'h1' ? 'h2' : 'h3';
  const sorted = [...outfit.items].sort(compareOutfitItems);
  const left = sorted.filter((i) => i.side === 'left');
  const right = sorted.filter((i) => i.side === 'right');
  return (
    <section className={fill ? `${styles.root} ${fillStyles.fill}` : styles.root} data-lookbook data-fill={fill ? '' : undefined}>
      <Title className={styles.title}>{outfit.title}</Title>
      <LookbookItemColumn side="left" items={left} itemHeading={itemHeading} />
      <LookbookModelFigure outfit={{ ...outfit, items: sorted }} preload={preload} />
      <LookbookItemColumn side="right" items={right} itemHeading={itemHeading} indexOffset={left.length} />
      <LookbookInteractions showArrows={outfit.showArrows ?? false} />
    </section>
  );
}
