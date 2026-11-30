import { POSTER_WIDTH } from './poster-constants';

const MARGIN_X = 20;
const CARD_WIDTH = 260;
// Card text must never sit on the photo: on a dark garment a price digit disappears ("199.000đ" read as "99.000đ").
const COLUMN_GAP = 12;
const MODEL_X = MARGIN_X + CARD_WIDTH + COLUMN_GAP;

/**
 * Dimensions of the 1080 × 1920 poster, in poster pixels. They size an exported image, not the admin UI,
 * so they are plain numbers here and not theme tokens. Tune the template in this one place.
 */
export const POSTER_LAYOUT = {
  /** Gap between the canvas edge and the outer edge of the card columns. */
  marginX: MARGIN_X,
  marginTop: 60,
  marginBottom: 60,
  /** Square product image cell; the card is as wide as the cell. */
  cardWidth: CARD_WIDTH,
  /** Gap between each card column and the model photo. */
  columnGap: COLUMN_GAP,
  /** Model photo area (cover crop, centred), between the two card columns. */
  modelX: MODEL_X,
  modelWidth: POSTER_WIDTH - 2 * MODEL_X,
  textGap: 18,
  nameFontPx: 28,
  nameLineHeight: 34,
  nameMaxLines: 3,
  subtitleFontPx: 24,
  subtitleLineHeight: 32,
  priceFontPx: 30,
  priceLineHeight: 40,
  /** Space between the name, subtitle and price lines. */
  lineGap: 6,
} as const;

export const POSTER_CONNECTOR_STYLE = {
  /** Same bend as the web lookbook: share of the horizontal span used for both Bézier handles. */
  curveRatio: 0.45,
  /** White stroke under the dark one so the line stays visible over dark clothes. */
  haloWidth: 9,
  lineWidth: 4,
  dotRadius: 11,
  dotRingWidth: 4,
  arrowLength: 26,
  arrowHalfAngle: Math.PI / 7,
  /** Number of straight segments used to test whether two curves cross. */
  sampleSegments: 24,
} as const;

export const POSTER_COLORS = {
  background: '#ffffff',
  tile: '#ffffff',
  text: '#111111',
  muted: '#4a4540',
  line: '#111111',
  halo: '#ffffff',
} as const;

/** Height of the text block reserved under the product image (three name lines, subtitle, price). */
export const POSTER_TEXT_BLOCK_HEIGHT =
  POSTER_LAYOUT.nameLineHeight * POSTER_LAYOUT.nameMaxLines +
  POSTER_LAYOUT.lineGap * 2 +
  POSTER_LAYOUT.subtitleLineHeight +
  POSTER_LAYOUT.priceLineHeight;
