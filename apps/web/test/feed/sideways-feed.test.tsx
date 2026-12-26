import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FeedLoadMore } from '@/components/feed/feed-load-more';
import { FeedPositionDots } from '@/components/feed/feed-position-dots';
import { FeedStepButtons } from '@/components/feed/feed-step-buttons';

vi.mock('@/lib/feed/load-feed-page-action', () => ({ loadFeedPage: vi.fn() }));

const WIDTH = 390;
const scrollTo = vi.fn();
const margins: (string | undefined)[] = [];

const renderFeed = (nextPage: number | null = null) => {
  const view = render(
    <div data-carousel="">
      <div data-feed>
        {['one', 'two', 'three'].map((slug) => <article key={slug} data-feed-slide={slug} />)}
        <FeedLoadMore nextPage={nextPage} size={3} collection="korean" basePath="/collections/korean" footer={null} />
      </div>
      <FeedStepButtons sideways />
      <FeedPositionDots initialCount={3} />
    </div>,
  );
  return { ...view, feed: view.container.querySelector<HTMLElement>('[data-feed]')! };
};

const currentDot = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('[aria-hidden="true"] > span')).findIndex((dot) => dot.hasAttribute('data-current'));

beforeEach(() => {
  scrollTo.mockReset();
  margins.length = 0;
  window.history.replaceState({}, '');
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal('IntersectionObserver', class {
    constructor(_: unknown, options?: IntersectionObserverInit) {
      margins.push(options?.rootMargin);
    }
    observe() {}
    disconnect() {}
  });
  HTMLElement.prototype.scrollTo = scrollTo as unknown as HTMLElement['scrollTo'];
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(3 * WIDTH);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(WIDTH);
  // jsdom has no layout: slides stand side by side, moved left by the scroll of the feed.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const feed = this.closest<HTMLElement>('[data-feed]');
    const index = feed ? Array.from(feed.querySelectorAll('[data-feed-slide]')).indexOf(this) : -1;
    return { top: 0, left: index < 0 ? 0 : index * WIDTH - feed!.scrollLeft } as DOMRect;
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo');
});

it('moves sideways with the buttons and the left and right keys, not with up and down', () => {
  const { feed } = renderFeed();
  fireEvent.click(screen.getByRole('button', { name: 'Outfit kế tiếp' }));
  expect(scrollTo).toHaveBeenLastCalledWith({ left: WIDTH, behavior: 'auto' });
  fireEvent.scroll(feed, { target: { scrollLeft: WIDTH } });
  fireEvent.keyDown(document.body, { key: 'ArrowRight' });
  expect(scrollTo).toHaveBeenLastCalledWith({ left: 2 * WIDTH, behavior: 'auto' });
  fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
  expect(scrollTo).toHaveBeenLastCalledWith({ left: 0, behavior: 'auto' });
  fireEvent.keyDown(document.body, { key: 'ArrowDown' });
  expect(scrollTo).toHaveBeenCalledTimes(3);
});

it('hints at the sideways swipe and marks the outfit on screen', () => {
  const { feed, container } = renderFeed();
  expect(screen.getByText('Vuốt ngang')).toBeInTheDocument();
  expect(currentDot(container)).toBe(0);
  fireEvent.scroll(feed, { target: { scrollLeft: 2 * WIDTH } });
  expect(screen.queryByText('Vuốt ngang')).toBeNull();
  expect(currentDot(container)).toBe(2);
  expect(screen.getByRole('button', { name: 'Outfit kế tiếp' })).toBeDisabled();
});

it('opens on the remembered outfit after Back and remembers a sideways swipe', () => {
  vi.useFakeTimers();
  window.history.replaceState({ feedSlide: { slug: 'two', index: 1 } }, '');
  const { feed } = renderFeed();
  expect(scrollTo).toHaveBeenCalledWith({ left: WIDTH, behavior: 'instant' });
  fireEvent.scroll(feed, { target: { scrollLeft: 2 * WIDTH } });
  act(() => vi.runAllTimers());
  expect(window.history.state).toMatchObject({ feedSlide: { slug: 'three', index: 2 } });
});

it('loads the next batch ahead on the right side', () => {
  renderFeed(2);
  expect(margins).toContain('0px 100% 0px 0px');
});
