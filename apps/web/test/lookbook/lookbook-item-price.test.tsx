import { render } from '@testing-library/react';
import { samplePublicOutfit } from '@under30ss/shared/fixtures';
import { describe, expect, it } from 'vitest';
import { LookbookItemCard } from '@/components/lookbook/lookbook-item-card';

const base = samplePublicOutfit.items[0]!;

describe('LookbookItemCard price', () => {
  it('shows the Vietnamese-formatted price inside the item link', () => {
    const { container } = render(
      <ul>
        <LookbookItemCard item={{ ...base, price: 289000 }} itemHeading="h2" index={0} />
      </ul>,
    );
    const link = container.querySelector('a[data-item-id]');
    expect(link?.querySelector('[data-item-price]')).toHaveTextContent('289.000đ');
    expect(container.querySelectorAll('a')).toHaveLength(1);
  });

  it('renders nothing extra when the item has no price', () => {
    const { price: _price, ...withoutPrice } = base;
    const { container } = render(
      <ul>
        <LookbookItemCard item={withoutPrice} itemHeading="h2" index={0} />
      </ul>,
    );
    expect(container.querySelector('[data-item-price]')).toBeNull();
  });
});
