import { render } from '@testing-library/react';
import { samplePublicOutfit } from '@under30ss/shared/fixtures';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import OutfitNumberPage, { generateMetadata } from '@/app/(public)/[number]/page';

const { getOutfitByNumber, getPublicSettings, notFound } = vi.hoisted(() => ({
  getOutfitByNumber: vi.fn(),
  getPublicSettings: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next/navigation', () => ({ notFound }));
vi.mock('@/components/public/related-outfits-section', () => ({
  RelatedOutfitsSection: ({ excludeSlug }: { excludeSlug?: string }) => <div data-testid="related" data-exclude={excludeSlug} />,
}));
vi.mock('@/lib/seo/public-data-loaders', () => ({ getOutfitByNumber, getPublicSettings }));

const settings = {
  siteName: 'Shop',
  seoTitle: 'Shop title',
  seoDescription: 'Shop description',
  ogImageUrl: null,
  looksPageSize: 12,
  relatedOutfitsCount: 8,
};
const params = (number: string) => ({ params: Promise.resolve({ number }) });

beforeAll(() => {
  vi.stubEnv('API_INTERNAL_URL', 'http://api.test:4000');
  vi.stubEnv('SITE_URL', 'https://shop.example.test');
  vi.stubEnv('MEDIA_PUBLIC_BASE_URL', '/media');
  vi.stubEnv('REVALIDATE_SECRET', 'test-secret-0123456789');
});

beforeEach(() => {
  getOutfitByNumber.mockReset();
  getPublicSettings.mockReset().mockResolvedValue(settings);
  notFound.mockClear();
});

describe('/[number]', () => {
  it.each(['015', 'abc', '0', '-1', '1000000', '1.5'])('404s on %s without calling the API', async (raw) => {
    await expect(OutfitNumberPage(params(raw))).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(generateMetadata(params(raw))).rejects.toThrow('NEXT_NOT_FOUND');
    expect(getOutfitByNumber).not.toHaveBeenCalled();
  });

  it('404s when no published outfit has that number', async () => {
    getOutfitByNumber.mockResolvedValue(null);
    await expect(OutfitNumberPage(params('15'))).rejects.toThrow('NEXT_NOT_FOUND');
    expect(getOutfitByNumber).toHaveBeenCalledWith(15);
  });

  it('renders the same lookbook page as /look/<slug>: one h1, JSON-LD, related section', async () => {
    getOutfitByNumber.mockResolvedValue(samplePublicOutfit);
    const { container } = render(await OutfitNumberPage(params('15')));
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    expect(container.querySelector('h1')).toHaveTextContent(samplePublicOutfit.title);
    expect(container.querySelectorAll('script[type="application/ld+json"]')).toHaveLength(1);
    expect(container.querySelector('[data-testid="related"]')).toHaveAttribute('data-exclude', samplePublicOutfit.slug);
  });

  it('keeps the canonical on /look/<slug>', async () => {
    getOutfitByNumber.mockResolvedValue(samplePublicOutfit);
    const metadata = await generateMetadata(params('15'));
    expect(String(metadata.alternates?.canonical)).toContain(`/look/${samplePublicOutfit.slug}`);
  });
});
