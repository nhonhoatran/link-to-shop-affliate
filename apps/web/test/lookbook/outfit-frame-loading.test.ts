import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { announceOutfitDrawn, watchOutfitFrame } from '@/components/lookbook/outfit-frame-loading';

type Report = { isIntersecting: boolean; intersectionRatio: number };
const observers: { feedRoot: boolean; run: (entry: Report) => void }[] = [];

const settle = () => vi.advanceTimersByTimeAsync(0);

const buildFeed = (loadedPosters: readonly boolean[]) => {
  document.body.innerHTML = `<div data-feed>${loadedPosters
    .map(() => '<article data-feed-slide><div class="frame"><img src="/poster.webp" alt="" data-outfit-poster></div></article>')
    .join('')}</div>`;
  const posters = Array.from(document.querySelectorAll('img'));
  // jsdom has neither image loading nor the `loading` property.
  posters.forEach((poster, index) => Object.assign(Object.defineProperty(poster, 'complete', { value: loadedPosters[index] }), { loading: 'lazy' }));
  return { posters, frames: Array.from(document.querySelectorAll<HTMLElement>('.frame')) };
};

const watch = (root: HTMLElement) => {
  const onWanted = vi.fn();
  const from = observers.length;
  const stop = watchOutfitFrame(root, onWanted);
  const [onScreen, nearby] = observers.slice(from);
  return {
    onWanted,
    stop,
    show: () => onScreen!.run({ isIntersecting: true, intersectionRatio: 1 }),
    comeNear: () => nearby!.run({ isIntersecting: true, intersectionRatio: 0 }),
  };
};

beforeEach(() => {
  observers.length = 0;
  vi.useFakeTimers();
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: (entries: Report[]) => void, options: { root?: Element | null }) {
      observers.push({ feedRoot: Boolean(options.root), run: (entry) => callback([entry]) });
    }
    observe() {}
    disconnect() {}
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('watchOutfitFrame', () => {
  it('fetches the posters of this and the next slide before the heavy page', async () => {
    const { posters, frames } = buildFeed([false, false, false]);
    const first = watch(frames[0]!);
    first.show();
    await settle();
    expect(posters.map((poster) => poster.loading)).toEqual(['eager', 'eager', 'lazy']);
    posters[0]!.dispatchEvent(new Event('load'));
    await settle();
    expect(first.onWanted).not.toHaveBeenCalled();
    posters[1]!.dispatchEvent(new Event('load'));
    await settle();
    expect(first.onWanted).toHaveBeenCalledOnce();
    expect(posters[2]!.loading).toBe('eager');
  });

  it('does not let a broken or hanging poster hold the page back', async () => {
    const { posters, frames } = buildFeed([true, false]);
    const broken = watch(frames[0]!);
    broken.show();
    posters[1]!.dispatchEvent(new Event('error'));
    await settle();
    expect(broken.onWanted).toHaveBeenCalledOnce();

    const { frames: hanging } = buildFeed([true, false]);
    const waiting = watch(hanging[0]!);
    waiting.show();
    await settle();
    expect(waiting.onWanted).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5000);
    expect(waiting.onWanted).toHaveBeenCalledOnce();
  });

  it('keeps the next page waiting until the one on screen has drawn, unless the visitor swipes to it', async () => {
    const { frames } = buildFeed([true, true, true]);
    const first = watch(frames[0]!);
    const second = watch(frames[1]!);
    second.comeNear();
    first.show();
    await settle();
    expect(first.onWanted).toHaveBeenCalledOnce();
    expect(second.onWanted).not.toHaveBeenCalled();
    announceOutfitDrawn(frames[0]!);
    await settle();
    expect(second.onWanted).toHaveBeenCalledOnce();

    const { frames: swiped } = buildFeed([true, true]);
    watch(swiped[0]!).show();
    const next = watch(swiped[1]!);
    next.comeNear();
    next.show();
    await settle();
    expect(next.onWanted).toHaveBeenCalledOnce();
  });

  it('loads nothing after it was stopped', async () => {
    const { posters, frames } = buildFeed([false]);
    const only = watch(frames[0]!);
    only.show();
    only.stop();
    posters[0]!.dispatchEvent(new Event('load'));
    await vi.advanceTimersByTimeAsync(5000);
    expect(only.onWanted).not.toHaveBeenCalled();
  });
});
