import { render, screen } from '@testing-library/react';
import { samplePublicOutfit } from '@under30ss/shared/fixtures';
import { describe, expect, it } from 'vitest';
import { OutfitFeedSlide } from '@/components/feed/outfit-feed-slide';

describe('OutfitFeedSlide', () => {
  it('shows the lookbook once, with the caption link and the shop button', () => {
    const { container } = render(<OutfitFeedSlide outfit={samplePublicOutfit} />);
    expect(container.querySelectorAll('[data-lookbook]')).toHaveLength(1);
    expect(screen.getByRole('link', { name: samplePublicOutfit.title })).toHaveAttribute('href', `/look/${samplePublicOutfit.slug}`);
    expect(screen.getByRole('button', { name: `Mua đồ trong outfit (${samplePublicOutfit.items.length} món)` })).toBeInTheDocument();
  });

  it('has no sideways photos: no model photo, no item photos, no photo dots or arrows', () => {
    const { container } = render(<OutfitFeedSlide outfit={samplePublicOutfit} />);
    expect(container.querySelector('[aria-roledescription="slide"]')).toBeNull();
    expect(screen.queryByRole('img', { name: /ảnh người mẫu/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Ảnh / })).toBeNull();
  });
});
