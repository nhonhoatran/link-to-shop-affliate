import { formatVnd } from '../format-vnd';
import { POSTER_HEIGHT, POSTER_WIDTH } from './poster-constants';
import { buildConnectors, pointOnConnector, type PosterConnector } from './poster-connectors';
import { POSTER_COLORS, POSTER_CONNECTOR_STYLE, POSTER_LAYOUT } from './poster-layout-constants';
import { computeContainRect, type PosterCardLayout, type PosterLayout } from './poster-layout';
import { fitPosterLine, wrapPosterText } from './wrap-poster-text';

export interface PosterImage {
  source: CanvasImageSource;
  width: number;
  height: number;
}

export interface PosterCardContent {
  name: string;
  subtitle?: string | undefined;
  /** Whole VND; no price line when absent. */
  price?: number | undefined;
}

export interface PosterDrawInput {
  layout: PosterLayout;
  model?: PosterImage | undefined;
  /** Card text by item id. */
  content: Record<string, PosterCardContent>;
  /** Product images by item id. */
  images: Record<string, PosterImage | undefined>;
  showArrows: boolean;
  /** CSS font-family list, already including fallbacks. */
  fontFamily: string;
}

const drawCard = (ctx: CanvasRenderingContext2D, card: PosterCardLayout, content: PosterCardContent | undefined, image: PosterImage | undefined, fontFamily: string) => {
  const { tile } = card;
  ctx.fillStyle = POSTER_COLORS.tile;
  ctx.fillRect(tile.x, tile.y, tile.width, tile.height);
  if (image) {
    const fit = computeContainRect(image, tile);
    ctx.drawImage(image.source, fit.x, fit.y, fit.width, fit.height);
  }
  if (!content) return;

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  let y = card.textTop;

  ctx.fillStyle = POSTER_COLORS.text;
  ctx.font = `700 ${POSTER_LAYOUT.nameFontPx}px ${fontFamily}`;
  const measure = (text: string) => ctx.measureText(text).width;
  const lines = wrapPosterText(content.name.toLocaleUpperCase('vi-VN'), card.textWidth, POSTER_LAYOUT.nameMaxLines, measure);
  for (const line of lines) {
    ctx.fillText(line, card.textX, y);
    y += POSTER_LAYOUT.nameLineHeight;
  }
  y += POSTER_LAYOUT.lineGap;

  if (content.subtitle) {
    ctx.fillStyle = POSTER_COLORS.muted;
    ctx.font = `italic 400 ${POSTER_LAYOUT.subtitleFontPx}px ${fontFamily}`;
    ctx.fillText(fitPosterLine(content.subtitle, card.textWidth, measure), card.textX, y);
    y += POSTER_LAYOUT.subtitleLineHeight + POSTER_LAYOUT.lineGap;
  }

  if (content.price !== undefined) {
    ctx.fillStyle = POSTER_COLORS.text;
    ctx.font = `700 ${POSTER_LAYOUT.priceFontPx}px ${fontFamily}`;
    ctx.fillText(formatVnd(content.price), card.textX, y);
  }
};

const tracePath = (ctx: CanvasRenderingContext2D, c: PosterConnector) => {
  ctx.beginPath();
  ctx.moveTo(c.p0.x, c.p0.y);
  ctx.bezierCurveTo(c.p1.x, c.p1.y, c.p2.x, c.p2.y, c.p3.x, c.p3.y);
};

/** Open arrowhead whose tip sits just outside the anchor circle. */
const traceArrow = (ctx: CanvasRenderingContext2D, c: PosterConnector) => {
  const before = pointOnConnector(c, 0.96);
  const angle = Math.atan2(c.p3.y - before.y, c.p3.x - before.x);
  const gap = POSTER_CONNECTOR_STYLE.dotRadius + POSTER_CONNECTOR_STYLE.dotRingWidth;
  const tip = { x: c.p3.x - Math.cos(angle) * gap, y: c.p3.y - Math.sin(angle) * gap };
  const { arrowLength, arrowHalfAngle } = POSTER_CONNECTOR_STYLE;
  ctx.beginPath();
  for (const sign of [1, -1]) {
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(tip.x - Math.cos(angle + sign * arrowHalfAngle) * arrowLength, tip.y - Math.sin(angle + sign * arrowHalfAngle) * arrowLength);
  }
};

const drawConnector = (ctx: CanvasRenderingContext2D, c: PosterConnector, showArrows: boolean) => {
  const { haloWidth, lineWidth, dotRadius, dotRingWidth } = POSTER_CONNECTOR_STYLE;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // White stroke first, dark stroke on top: readable over both light and dark clothes.
  for (const [color, width] of [[POSTER_COLORS.halo, haloWidth], [POSTER_COLORS.line, lineWidth]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    tracePath(ctx, c);
    ctx.stroke();
    if (showArrows) {
      traceArrow(ctx, c);
      ctx.stroke();
    }
  }
  ctx.beginPath();
  ctx.arc(c.p3.x, c.p3.y, dotRadius, 0, Math.PI * 2);
  ctx.fillStyle = POSTER_COLORS.halo;
  ctx.fill();
  ctx.lineWidth = dotRingWidth;
  ctx.strokeStyle = POSTER_COLORS.line;
  ctx.stroke();
};

/** Draws the whole poster at 1080 × 1920 into `ctx`. Connectors and anchor circles are always drawn; arrowheads only when `showArrows`. */
export const drawPoster = (ctx: CanvasRenderingContext2D, input: PosterDrawInput): void => {
  const { layout, model, content, images, showArrows, fontFamily } = input;
  ctx.fillStyle = POSTER_COLORS.background;
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);

  if (model) {
    const { modelCrop: crop, modelRect: rect } = layout;
    ctx.drawImage(model.source, crop.x, crop.y, crop.width, crop.height, rect.x, rect.y, rect.width, rect.height);
  }
  for (const card of layout.cards) drawCard(ctx, card, content[card.id], images[card.id], fontFamily);
  for (const connector of buildConnectors(layout)) drawConnector(ctx, connector, showArrows);
};
