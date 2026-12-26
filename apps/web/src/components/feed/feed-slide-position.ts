export const EDGE_TOLERANCE_PX = 2;

export const feedSlides = (scroller: HTMLElement): HTMLElement[] => Array.from(scroller.querySelectorAll<HTMLElement>('[data-feed-slide]'));

export const slideTop = (slide: Element, scroller: HTMLElement): number =>
  slide.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;

export const nearestSlide = (slides: readonly Element[], scroller: HTMLElement): { index: number; tops: number[] } => {
  const tops = slides.map((slide) => slideTop(slide, scroller));
  let index = 0;
  tops.forEach((top, i) => {
    if (Math.abs(top - scroller.scrollTop) < Math.abs(tops[index]! - scroller.scrollTop)) index = i;
  });
  return { index, tops };
};
