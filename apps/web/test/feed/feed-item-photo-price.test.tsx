import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PublicOutfitItemDto } from '@under30ss/shared';
import { FeedItemPhoto } from '@/components/feed/feed-item-photo';

const item = (overrides: Partial<PublicOutfitItemDto> = {}) =>
  ({
    id: 'i1',
    name: 'Áo blazer',
    image: { url: '/media/a.webp', width: 600, height: 800 },
    side: 'left',
    order: 0,
    affiliateUrl: 'https://shop.test/a',
    ...overrides,
  }) as PublicOutfitItemDto;

describe('FeedItemPhoto price', () => {
  it('shows the formatted price line when the item has one', () => {
    render(
      <ul>
        <FeedItemPhoto item={item({ price: 289000 })} label="1/1" />
      </ul>,
    );
    expect(screen.getByText('289.000đ')).toBeInTheDocument();
  });

  it('shows no price line without a price', () => {
    const { container } = render(
      <ul>
        <FeedItemPhoto item={item()} label="1/1" />
      </ul>,
    );
    expect(container.querySelector('[data-item-price]')).toBeNull();
  });
});
