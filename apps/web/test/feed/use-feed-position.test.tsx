import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FeedLoadMore } from '@/components/feed/feed-load-more';

const { loadFeedPage } = vi.hoisted(() => ({ loadFeedPage: vi.fn() }));
vi.mock('@/lib/feed/load-feed-page-action', () => ({ loadFeedPage }));

const SLIDE_HEIGHT = 700;
const scrollTo = vi.fn();
const slide = (slug: string) => <article key={slug} data-feed-slide={slug} />;

const renderFeed = (nextPage: number | null) => {
  const view = render(
    <div data-feed>
      {slide('one')}
      {slide('two')}
      <FeedLoadMore nextPage={nextPage} size={2} basePath="/" footer={null} />
    </div>,
  );
  return view.container.querySelector<HTMLElement>('[data-feed]')!;
};

beforeEach(() => {
  loadFeedPage.mockReset();
  scrollTo.mockReset();
  window.history.replaceState({ __NA: true }, '');
  vi.stubGlobal('IntersectionObserver', undefined);
  HTMLElement.prototype.scrollTo = scrollTo as unknown as HTMLElement['scrollTo'];
  // jsdom has no layout: slides are stacked by their order, moved up by the scroll of the feed.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const feed = this.closest<HTMLElement>('[data-feed]');
    const index = feed ? Array.from(feed.querySelectorAll('[data-feed-slide]')).indexOf(this) : -1;
    return { top: index < 0 ? 0 : index * SLIDE_HEIGHT - feed!.scrollTop } as DOMRect;
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo');
});

describe('feed position', () => {
  it('remembers the outfit on screen without losing what the router keeps in the history entry', () => {
    vi.useFakeTimers();
    const feed = renderFeed(null);
    fireEvent.scroll(feed, { target: { scrollTop: SLIDE_HEIGHT } });
    act(() => vi.runAllTimers());
    expect(window.history.state).toEqual({ __NA: true, feedSlide: { slug: 'two', index: 1 } });
  });

  it('remembers it on a tap that comes before the scroll settles', () => {
    const feed = renderFeed(null);
    fireEvent.scroll(feed, { target: { scrollTop: SLIDE_HEIGHT } });
    fireEvent.click(feed);
    expect(window.history.state).toMatchObject({ feedSlide: { slug: 'two' } });
  });

  it('opens on the remembered outfit after Back', () => {
    window.history.replaceState({ feedSlide: { slug: 'two', index: 1 } }, '');
    renderFeed(null);
    expect(scrollTo).toHaveBeenCalledWith({ top: SLIDE_HEIGHT, behavior: 'instant' });
  });

  it('loads later batches until the remembered outfit is there', async () => {
    window.history.replaceState({ feedSlide: { slug: 'five', index: 4 } }, '');
    loadFeedPage
      .mockResolvedValueOnce({ slides: [slide('three'), slide('four')], nextPage: 3 })
      .mockResolvedValueOnce({ slides: [slide('five'), slide('six')], nextPage: 4 });
    renderFeed(2);
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ top: 4 * SLIDE_HEIGHT, behavior: 'instant' }));
    expect(loadFeedPage).toHaveBeenCalledTimes(2);
  });

  it('stays at the start when the remembered outfit is gone or nothing was remembered', () => {
    renderFeed(null);
    window.history.replaceState({ feedSlide: { slug: 'deleted', index: 1 } }, '');
    renderFeed(null);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('does not load the whole feed for an outfit that is gone', async () => {
    window.history.replaceState({ feedSlide: { slug: 'deleted', index: 1 } }, '');
    let page = 2;
    loadFeedPage.mockImplementation(async () => ({ slides: [slide(`a${page}`), slide(`b${page}`)], nextPage: (page += 1) }));
    renderFeed(2);
    await waitFor(() => expect(document.querySelectorAll('[data-feed-slide]')).toHaveLength(4));
    await act(async () => undefined);
    expect(loadFeedPage).toHaveBeenCalledTimes(1);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('gives up the jump once the visitor touches the page', async () => {
    window.history.replaceState({ feedSlide: { slug: 'three', index: 2 } }, '');
    let resolve: (value: unknown) => void = () => undefined;
    loadFeedPage.mockReturnValue(new Promise((r) => (resolve = r)));
    const feed = renderFeed(2);
    fireEvent.pointerDown(feed);
    await act(async () => resolve({ slides: slide('three'), nextPage: null }));
    expect(document.querySelectorAll('[data-feed-slide]')).toHaveLength(3);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('never writes into the history entry of another page', () => {
    const feed = renderFeed(null);
    window.history.pushState({}, '', '/elsewhere');
    fireEvent.scroll(feed, { target: { scrollTop: SLIDE_HEIGHT } });
    fireEvent.click(feed);
    expect(window.history.state).toEqual({});
    window.history.replaceState({}, '', '/');
  });
});
