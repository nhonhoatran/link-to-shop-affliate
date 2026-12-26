export const EDGE_TOLERANCE_PX = 2;

export const feedSlides = (scroller: HTMLElement): HTMLElement[] => Array.from(scroller.querySelectorAll<HTMLElement>('[data-feed-slide]'));

/** Collections swipe sideways; every other feed moves up and down. */
export const isSideways = (scroller: Element): boolean => scroller.closest('[data-carousel]') !== null;

export const scrollOffset = (scroller: HTMLElement): number => (isSideways(scroller) ? scroller.scrollLeft : scroller.scrollTop);

export const maxScrollOffset = (scroller: HTMLElement): number =>
  isSideways(scroller) ? scroller.scrollWidth - scroller.clientWidth : scroller.scrollHeight - scroller.clientHeight;

export const scrollToOffset = (scroller: HTMLElement, offset: number, behavior: ScrollBehavior): void =>
  scroller.scrollTo(isSideways(scroller) ? { left: offset, behavior } : { top: offset, behavior });

export const slideOffset = (slide: Element, scroller: HTMLElement): number => {
  const edge = isSideways(scroller) ? 'left' : 'top';
  return slide.getBoundingClientRect()[edge] - scroller.getBoundingClientRect()[edge] + scrollOffset(scroller);
};

export const nearestSlide = (slides: readonly Element[], scroller: HTMLElement): { index: number; offsets: number[] } => {
  const offsets = slides.map((slide) => slideOffset(slide, scroller));
  const current = scrollOffset(scroller);
  let index = 0;
  offsets.forEach((offset, i) => {
    if (Math.abs(offset - current) < Math.abs(offsets[index]! - current)) index = i;
  });
  return { index, offsets };
};
