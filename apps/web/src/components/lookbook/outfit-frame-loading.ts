// Half a screen past the feed reaches the previous and next slide only, whichever way the feed moves.
const NEIGHBOUR_MARGIN = '50%';
// A poster that hangs must not keep the outfit itself from loading.
const MAX_POSTER_WAIT_MS = 4000;
const DRAWN_EVENT = 'outfit-drawn';
const POSTER = 'img[data-outfit-poster]';

const nextEvent = (target: EventTarget, types: readonly string[], signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    for (const type of types) target.addEventListener(type, () => resolve(), { once: true, signal });
  });

const loadPoster = async (poster: HTMLImageElement | null | undefined, signal: AbortSignal): Promise<void> => {
  if (!poster) return;
  poster.loading = 'eager';
  if (!poster.complete) await nextEvent(poster, ['load', 'error'], signal);
};

const nextSlides = (root: Element): (Element | null | undefined)[] => {
  const next = root.closest('[data-feed-slide]')?.nextElementSibling;
  return [next, next?.nextElementSibling];
};

/**
 * An outfit page weighs hundreds of kilobytes, a poster about a hundred. On a slow line the order decides what a visitor
 * waits for: posters of this and the next slide, then this page, then the pages next to it.
 */
export const watchOutfitFrame = (root: HTMLElement, onWanted: () => void): (() => void) => {
  const stop = new AbortController();
  const { signal } = stop;
  const feed = root.closest('[data-feed]');
  let started = false;

  const load = async () => {
    if (started) return;
    started = true;
    const [next, later] = nextSlides(root).map((slide) => slide?.querySelector<HTMLImageElement>(POSTER));
    const posters = Promise.all([loadPoster(root.querySelector<HTMLImageElement>(POSTER), signal), loadPoster(next, signal)]);
    await Promise.race([posters, new Promise((resolve) => setTimeout(resolve, MAX_POSTER_WAIT_MS))]);
    if (signal.aborted) return;
    onWanted();
    void loadPoster(later, signal);
  };

  const loadWhenQuiet = async () => {
    if (document.readyState !== 'complete') await nextEvent(window, ['load'], signal);
    // Observers report in no fixed order: let the slide on screen say first that it is loading.
    await new Promise((resolve) => setTimeout(resolve, 0));
    while (!signal.aborted && feed?.querySelector('[data-outfit-loading]')) await nextEvent(feed, [DRAWN_EVENT], signal);
    if (!signal.aborted) await load();
  };

  // Touching the edge also counts as intersecting; only a visible part does here.
  const onScreen = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.intersectionRatio > 0)) return;
    onScreen.disconnect();
    if (root.dataset.outfitDrawn === undefined) root.dataset.outfitLoading = '';
    void load();
  }, { threshold: [0, 0.01] });
  const nearby = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    nearby.disconnect();
    void loadWhenQuiet();
  }, { root: feed, rootMargin: NEIGHBOUR_MARGIN });
  onScreen.observe(root);
  nearby.observe(root);
  return () => {
    onScreen.disconnect();
    nearby.disconnect();
    stop.abort();
  };
};

export const announceOutfitDrawn = (root: HTMLElement | null): void => {
  if (!root) return;
  delete root.dataset.outfitLoading;
  root.dataset.outfitDrawn = '';
  root.dispatchEvent(new Event(DRAWN_EVENT, { bubbles: true }));
};
