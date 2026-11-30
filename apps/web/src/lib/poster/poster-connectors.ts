import { POSTER_CONNECTOR_STYLE } from './poster-layout-constants';
import type { Point, PosterLayout } from './poster-layout';

export interface PosterConnector {
  id: string;
  /** Cubic Bezier: start on the inner edge of the product image, two handles, then the anchor. */
  p0: Point;
  p1: Point;
  p2: Point;
  p3: Point;
}

/** Same construction as the web lookbook (`computeConnectorPath`): leaves the card horizontally, bends to the anchor. */
export const buildConnectors = (
  layout: PosterLayout,
  curveRatio: number = POSTER_CONNECTOR_STYLE.curveRatio,
): PosterConnector[] =>
  layout.cards.flatMap((card) => {
    const end = layout.anchors[card.id];
    if (!end) return [];
    const start: Point = {
      x: card.side === 'left' ? card.tile.x + card.tile.width : card.tile.x,
      y: card.tile.y + card.tile.height / 2,
    };
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    return [
      {
        id: card.id,
        p0: start,
        p1: { x: start.x + dx * curveRatio, y: start.y },
        p2: { x: end.x - dx * curveRatio, y: end.y - dy * curveRatio },
        p3: end,
      },
    ];
  });

export const pointOnConnector = (c: PosterConnector, t: number): Point => {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const d = 3 * u * t * t;
  const e = t * t * t;
  return {
    x: a * c.p0.x + b * c.p1.x + d * c.p2.x + e * c.p3.x,
    y: a * c.p0.y + b * c.p1.y + d * c.p2.y + e * c.p3.y,
  };
};

/** The curve as a polyline, used to test crossings. */
export const sampleConnector = (c: PosterConnector, segments: number = POSTER_CONNECTOR_STYLE.sampleSegments): Point[] =>
  Array.from({ length: segments + 1 }, (_, i) => pointOnConnector(c, i / segments));

const orientation = (a: Point, b: Point, c: Point): number =>
  Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));

/** Proper intersection (touching at an end point does not count). */
export const segmentsCross = (a: Point, b: Point, c: Point, d: Point): boolean =>
  orientation(a, b, c) * orientation(a, b, d) < 0 && orientation(c, d, a) * orientation(c, d, b) < 0;

const polylinesCross = (first: Point[], second: Point[]): boolean => {
  for (let i = 0; i < first.length - 1; i++) {
    for (let j = 0; j < second.length - 1; j++) {
      if (segmentsCross(first[i]!, first[i + 1]!, second[j]!, second[j + 1]!)) return true;
    }
  }
  return false;
};

/** Pairs of item ids whose connectors cross each other. */
export const findConnectorCrossings = (connectors: readonly PosterConnector[]): [string, string][] => {
  const lines = connectors.map((connector) => ({ id: connector.id, points: sampleConnector(connector) }));
  const pairs: [string, string][] = [];
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      if (polylinesCross(lines[i]!.points, lines[j]!.points)) pairs.push([lines[i]!.id, lines[j]!.id]);
    }
  }
  return pairs;
};
