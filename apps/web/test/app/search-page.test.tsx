import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sampleCollectionCards, sampleOutfitCards, samplePublicOutfit } from '@under30ss/shared/fixtures';
import SearchPage, { generateMetadata } from '@/app/(public)/search/page';

const { findOutfitByNumberFresh, getPublicCollectionPage, getPublicSettings, notFound, redirect, searchPublicOutfits } = vi.hoisted(
  () => ({
    findOutfitByNumberFresh: vi.fn(),
    getPublicCollectionPage: vi.fn(),
    getPublicSettings: vi.fn(),
    searchPublicOutfits: vi.fn(),
    notFound: vi.fn(() => {
      throw new Error('NEXT_NOT_FOUND');
    }),
    redirect: vi.fn((url: string) => {
      throw new Error(`NEXT_REDIRECT ${url}`);
    }),
  }),
);

vi.mock('next/navigation', () => ({ notFound, redirect }));
vi.mock('@/lib/seo/public-collection-loaders', () => ({ getPublicCollectionPage }));
vi.mock('@/lib/seo/public-data-loaders', () => ({ findOutfitByNumberFresh, getPublicSettings, searchPublicOutfits }));

const settings = {
  siteName: 'Shop',
  seoTitle: 'Shop title',
  seoDescription: 'Shop description',
  ogImageUrl: null,
  looksPageSize: 2,
  relatedOutfitsCount: 8,
};
const search = (params: { q?: string; page?: string }) => ({ searchParams: Promise.resolve(params) });
const outfitList = (total: number, page = 1) => ({ items: sampleOutfitCards.slice(0, 2), total, page, size: 2 });
const collectionList = (total: number) => ({ items: sampleCollectionCards.slice(0, Math.min(total, 2)), total, page: 1, size: 2 });
const empty = { items: [], total: 0, page: 1, size: 2 };

beforeEach(() => {
  findOutfitByNumberFresh.mockReset().mockResolvedValue(null);
  getPublicCollectionPage.mockReset().mockResolvedValue(collectionList(3));
  getPublicSettings.mockReset().mockResolvedValue(settings);
  searchPublicOutfits.mockReset().mockResolvedValue(outfitList(5));
  notFound.mockClear();
  redirect.mockClear();
});

describe('/search', () => {
  it('prompts for a keyword without calling the API when q is empty', async () => {
    render(await SearchPage(search({ q: '   ' })));
    expect(screen.getByRole('heading', { level: 1, name: 'Tìm kiếm' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Nhập tên outfit, món đồ hoặc số outfit' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem tất cả outfit' })).toHaveAttribute('href', '/looks');
    expect(screen.getByRole('search')).toHaveAttribute('action', '/search');
    expect(screen.queryByRole('link', { name: 'Xoá tìm kiếm' })).toBeNull();
    expect(searchPublicOutfits).not.toHaveBeenCalled();
    expect(getPublicCollectionPage).not.toHaveBeenCalled();
  });

  it('redirects #15 to the canonical look page when that outfit is published', async () => {
    findOutfitByNumberFresh.mockResolvedValue(samplePublicOutfit);
    await expect(SearchPage(search({ q: '#15' }))).rejects.toThrow('NEXT_REDIRECT');
    expect(findOutfitByNumberFresh).toHaveBeenCalledWith(15);
    expect(redirect).toHaveBeenCalledWith(`/look/${samplePublicOutfit.slug}`);
    expect(searchPublicOutfits).not.toHaveBeenCalled();
  });

  it('falls back to a text search when no published outfit has that number', async () => {
    render(await SearchPage(search({ q: '15' })));
    expect(redirect).not.toHaveBeenCalled();
    expect(searchPublicOutfits).toHaveBeenCalledWith('15', 1, settings.looksPageSize);
  });

  it('does not treat words as outfit numbers', async () => {
    render(await SearchPage(search({ q: 'ao so mi' })));
    expect(findOutfitByNumberFresh).not.toHaveBeenCalled();
    expect(getPublicCollectionPage).toHaveBeenCalledWith(1, settings.looksPageSize, 'ao so mi');
  });

  it('shows outfits first, then matching collections with a see-all link, and a result count', async () => {
    const { container } = render(await SearchPage(search({ q: 'summer & sun' })));
    const headings = [...container.querySelectorAll('h2')].map((h) => h.textContent);
    expect(headings).toEqual(['Outfit', 'Bộ sưu tập']);
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(4);
    expect(screen.getByText('5 outfit, 3 bộ sưu tập cho “summer & sun”')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem tất cả 3 bộ sưu tập' })).toHaveAttribute(
      'href',
      '/collections?q=summer+%26+sun',
    );
    expect(screen.getByRole('searchbox')).toHaveValue('summer & sun');
    expect(screen.getByRole('link', { name: 'Xoá tìm kiếm' })).toHaveAttribute('href', '/search');
  });

  it('uses the configured collections label and hides see-all when every collection is shown', async () => {
    getPublicSettings.mockResolvedValue({ ...settings, collectionsLabel: 'Phong cách' });
    getPublicCollectionPage.mockResolvedValue(collectionList(2));
    render(await SearchPage(search({ q: 'he' })));
    expect(screen.getByRole('heading', { level: 2, name: 'Phong cách' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Xem tất cả \d+/ })).toBeNull();
  });

  it('uses the configured collections label in the summary and the see-all link', async () => {
    getPublicSettings.mockResolvedValue({ ...settings, collectionsLabel: 'Lookbook' });
    render(await SearchPage(search({ q: 'he' })));
    expect(screen.getByText('5 outfit, 3 lookbook cho “he”')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem tất cả 3 lookbook' })).toBeInTheDocument();
    expect(screen.queryByText(/bộ sưu tập/)).toBeNull();
  });

  it('paginates outfits with /search?page=n&q= links and shows collections only on page 1', async () => {
    searchPublicOutfits.mockResolvedValue(outfitList(5, 2));
    render(await SearchPage(search({ q: 'summer', page: '2' })));
    expect(searchPublicOutfits).toHaveBeenCalledWith('summer', 2, settings.looksPageSize);
    expect(screen.getByRole('link', { name: 'Sau' })).toHaveAttribute('href', '/search?page=3&q=summer');
    expect(screen.getByRole('link', { name: 'Trước' })).toHaveAttribute('href', '/search?q=summer');
    expect(screen.queryByRole('heading', { level: 2, name: 'Bộ sưu tập' })).toBeNull();
  });

  it('shows collections alone when no outfit matches', async () => {
    searchPublicOutfits.mockResolvedValue(empty);
    render(await SearchPage(search({ q: 'streetwear' })));
    expect(screen.queryByRole('heading', { level: 2, name: 'Outfit' })).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Bộ sưu tập' })).toBeInTheDocument();
  });

  it('keeps the keyword and a clear link when nothing matches', async () => {
    searchPublicOutfits.mockResolvedValue(empty);
    getPublicCollectionPage.mockResolvedValue(empty);
    render(await SearchPage(search({ q: 'none' })));
    expect(screen.getByRole('heading', { level: 2, name: 'Không tìm thấy kết quả' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toHaveValue('none');
    expect(screen.getByRole('link', { name: 'Xoá tìm kiếm' })).toHaveAttribute('href', '/search');
    expect(notFound).not.toHaveBeenCalled();
  });

  it('calls notFound() beyond the last page', async () => {
    searchPublicOutfits.mockResolvedValue({ items: [], total: 5, page: 9, size: 2 });
    await expect(SearchPage(search({ q: 'summer', page: '9' }))).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('keeps search pages out of the index without a canonical', async () => {
    const metadata = await generateMetadata(search({ q: 'summer' }));
    expect(metadata.robots).toMatchObject({ index: false, follow: true });
    expect(metadata.title).toBe('Tìm kiếm: summer | Shop');
    expect(metadata.alternates).toBeUndefined();
  });
});
