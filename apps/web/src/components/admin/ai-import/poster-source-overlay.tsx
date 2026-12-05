'use client';

import Image from 'next/image';
import { useRef } from 'react';
import { percentRectSchema, type DesktopDraft, type PercentPoint } from '@under30ss/shared';
import styles from '../admin.module.css';
import { anchorFromPointer } from '../anchor-from-pointer';
import { ANCHOR_CLICK_HINT, SOURCE_ALT, SOURCE_LEGEND, anchorPinLabel } from './ai-import-copy';
import type { PosterSource } from './poster-crop-preview';
import reviewStyles from './poster-review.module.css';

interface PosterSourceOverlayProps {
  source: PosterSource;
  draft: DesktopDraft;
  selectedId: string | null;
  /** Click on the poster sets the anchor of the selected item; off once the draft is locked. */
  editable: boolean;
  onAnchor: (id: string, anchor: PercentPoint) => void;
}

const rectStyle = (rect: { x: number; y: number; width: number; height: number }) => ({
  left: `${rect.x}%`,
  top: `${rect.y}%`,
  width: `${rect.width}%`,
  height: `${rect.height}%`,
});

/** The original poster with the model crop (dashed), the selected item crop (solid) and every anchor drawn over it. */
export function PosterSourceOverlay({ source, draft, selectedId, editable, onAnchor }: PosterSourceOverlayProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const selected = draft.items.find((item) => item.id === selectedId);
  const model = percentRectSchema.safeParse(draft.modelCrop);
  const itemCrop = percentRectSchema.safeParse(selected?.crop);
  const canPlace = editable && selected !== undefined;

  const place = (clientX: number, clientY: number) => {
    const rect = boxRef.current?.getBoundingClientRect();
    const anchor = selected && rect ? anchorFromPointer(clientX, clientY, rect) : null;
    if (selected && anchor) onAnchor(selected.id, anchor);
  };

  return (
    <div>
      <div
        ref={boxRef}
        className={`${reviewStyles.sourceCanvas} ${canPlace ? reviewStyles.sourcePlaceable : ''}`}
        style={{ aspectRatio: source.width / source.height }}
        data-testid="poster-source-canvas"
        onClick={(event) => {
          if (canPlace) place(event.clientX, event.clientY);
        }}
      >
        <Image src={source.url} alt={SOURCE_ALT} width={source.width} height={source.height} sizes="(min-width: 1100px) 33vw, 100vw" unoptimized draggable={false} className={reviewStyles.sourceImage} />
        {model.success ? <span className={reviewStyles.outlineModel} aria-hidden="true" style={rectStyle(model.data)} /> : null}
        {itemCrop.success ? <span className={reviewStyles.outlineItem} aria-hidden="true" style={rectStyle(itemCrop.data)} /> : null}
        {draft.items.map((item) =>
          item.sourceAnchor ? (
            <span
              key={item.id}
              role="img"
              aria-label={anchorPinLabel(item.name)}
              title={item.name}
              className={`${reviewStyles.pin} ${item.id === selectedId ? reviewStyles.pinSelected : ''}`}
              style={{ left: `${item.sourceAnchor.x}%`, top: `${item.sourceAnchor.y}%` }}
            />
          ) : null,
        )}
      </div>
      <p className={styles.hint}>{SOURCE_LEGEND}</p>
      {canPlace ? <p className={styles.hint}>{ANCHOR_CLICK_HINT}</p> : null}
    </div>
  );
}
