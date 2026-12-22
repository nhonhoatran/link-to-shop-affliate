import type { CSSProperties } from 'react';
import type { PublicOutfitCardDto } from '@under30ss/shared';
import motion from '@/styles/motion-primitives.module.css';
import { collectionGridImageSizes } from './collection-card-image-sizes';
import { OutfitCard, type OutfitCardHeadingLevel } from './outfit-card';
import { COLLECTION_GRID_COLUMNS, OUTFIT_GRID_DESKTOP_COLUMNS, OUTFIT_GRID_MEDIUM_COLUMNS } from './outfit-grid-columns';
import styles from './outfit-card.module.css';

interface OutfitCardGridProps {
  items: readonly PublicOutfitCardDto[];
  headingLevel: OutfitCardHeadingLevel;
  /** Also raises the fetch priority of the first row; use only when the grid is the main content. */
  highPriorityFirstRow?: boolean;
  columnsDesktop?: number;
  layout?: 'default' | 'collection';
}

export function OutfitCardGrid({
  items,
  headingLevel,
  highPriorityFirstRow = false,
  layout = 'default',
  columnsDesktop = layout === 'collection' ? COLLECTION_GRID_COLUMNS : OUTFIT_GRID_DESKTOP_COLUMNS,
}: OutfitCardGridProps) {
  const gridStyle = {
    '--outfit-columns': columnsDesktop,
    '--outfit-columns-md': Math.min(OUTFIT_GRID_MEDIUM_COLUMNS, columnsDesktop),
  } as CSSProperties;
  return (
    <ul className={styles.grid} style={gridStyle} data-layout={layout}>
      {items.map((outfit, index) => (
        <li key={outfit.slug} className={`${styles.cell} ${motion.revealOnScroll}`}>
          <OutfitCard
            outfit={outfit}
            headingLevel={headingLevel}
            sizes={layout === 'collection' ? collectionGridImageSizes(columnsDesktop) : undefined}
            firstRow={index < columnsDesktop}
            highPriority={highPriorityFirstRow && index === 0}
          />
        </li>
      ))}
    </ul>
  );
}
