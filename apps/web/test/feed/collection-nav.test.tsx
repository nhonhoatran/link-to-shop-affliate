import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { CollectionNav } from '@/components/feed/collection-nav';
import { FEED_COPY } from '@/components/public/public-copy';

it('tracks horizontal swipes and moves by one viewport with buttons and keys', () => {
  const { container } = render(
    <div>
      <div data-feed>{[1, 2, 3].map((id) => <article key={id} data-feed-slide />)}</div>
      <CollectionNav initialCount={3} />
    </div>,
  );
  const feed = container.querySelector<HTMLElement>('[data-feed]')!;
  Object.defineProperty(feed, 'clientWidth', { value: 390 });
  feed.scrollTo = vi.fn();
  expect(screen.getByLabelText(FEED_COPY.previous)).toBeDisabled();
  fireEvent.click(screen.getByLabelText(FEED_COPY.next));
  expect(feed.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ left: 390 }));
  fireEvent.scroll(feed, { target: { scrollLeft: 390 } });
  expect(screen.getByLabelText(FEED_COPY.position(2, 3))).toHaveAttribute('aria-current', 'true');
  fireEvent.keyDown(document.body, { key: 'ArrowRight' });
  expect(feed.scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ left: 780 }));
  fireEvent.click(screen.getByLabelText(FEED_COPY.position(1, 3)));
  expect(feed.scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ left: 0 }));
});
