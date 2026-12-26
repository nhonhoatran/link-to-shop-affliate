import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { samplePublicOutfit } from '@under30ss/shared/fixtures';
import type { PublicOutfitDto } from '@under30ss/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LookbookLayout } from '@/components/lookbook';

const REL = 'sponsored nofollow noopener noreferrer';

describe('LookbookLayout', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('renders the original HTML in an isolated frame instead of rebuilding its cards', () => {
    const { container } = render(<LookbookLayout outfit={{ ...samplePublicOutfit, hasHtml: true }} />);
    const frame = screen.getByTitle(samplePublicOutfit.title);
    expect(frame).toHaveAttribute('src', '/api/public/outfits/' + samplePublicOutfit.slug + '/html');
    expect(frame.getAttribute('sandbox')).toContain('allow-scripts');
    expect(frame.getAttribute('sandbox')).not.toContain('allow-same-origin');
    expect(container.querySelector('[data-item-id]')).toBeNull();
  });

  it('shows the poster at once and reveals the versioned HTML page only when it has drawn', () => {
    const posterImage = { key: 'p', url: '/media/poster.webp', width: 900, height: 1600 };
    const { container } = render(<LookbookLayout outfit={{ ...samplePublicOutfit, hasHtml: true, htmlVersion: 'abc123', posterImage }} />);
    expect(decodeURIComponent(container.querySelector('img')!.getAttribute('src')!)).toContain(posterImage.url);
    const frame = screen.getByTitle(samplePublicOutfit.title);
    expect(frame.getAttribute('src')).toMatch(/\/html\?v=abc123$/);
    expect(frame).not.toHaveAttribute('data-drawn');
    fireEvent.load(frame);
    expect(frame).toHaveAttribute('data-drawn');
  });

  it('answers a tap on the poster until the links work', () => {
    const { container } = render(<LookbookLayout outfit={{ ...samplePublicOutfit, hasHtml: true }} />);
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.click(container.querySelector('[data-outfit-poster]')!);
    expect(screen.getByRole('status')).toHaveTextContent('Đang tải link mua, chờ chút nhé');
    fireEvent.load(screen.getByTitle(samplePublicOutfit.title));
    expect(screen.getByRole('status')).toHaveTextContent('Giờ bấm vào món được rồi');
  });

  it('shows the page anyway when something inside it never finishes loading', () => {
    vi.useFakeTimers();
    render(<LookbookLayout outfit={{ ...samplePublicOutfit, hasHtml: true }} />);
    const frame = screen.getByTitle(samplePublicOutfit.title);
    act(() => vi.advanceTimersByTime(14_000));
    expect(frame).not.toHaveAttribute('data-drawn');
    act(() => vi.advanceTimersByTime(1_000));
    expect(frame).toHaveAttribute('data-drawn');
    vi.useRealTimers();
  });

  it('loads the page of an off-screen slide only when it comes near', async () => {
    const observers: { run: (entry: object) => void }[] = [];
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: (entries: object[]) => void) {
        observers.push({ run: (entry) => callback([entry]) });
      }
      observe() {}
      disconnect() {}
    });
    const { container } = render(<LookbookLayout outfit={{ ...samplePublicOutfit, hasHtml: true }} />);
    act(() => observers.forEach(({ run }) => run({ isIntersecting: false, intersectionRatio: 0 })));
    expect(screen.queryByTitle(samplePublicOutfit.title)).toBeNull();
    act(() => observers[1]!.run({ isIntersecting: true, intersectionRatio: 0 }));
    Object.defineProperty(container.querySelector('[data-outfit-poster]')!, 'complete', { value: true });
    expect(await screen.findByTitle(samplePublicOutfit.title)).toBeInTheDocument();
  });

  it.each([
    [{ htmlAspectRatio: 0.5625 }, 'no'],
    [{ htmlAspectRatio: 0.5625, htmlScrolls: true }, 'auto'],
    [{}, 'auto'],
  ])('shows a scrollbar only for files without a declared size: %o', (source, scrolling) => {
    render(<LookbookLayout outfit={{ ...samplePublicOutfit, hasHtml: true, ...source }} />);
    expect(screen.getByTitle(samplePublicOutfit.title)).toHaveAttribute('scrolling', scrolling);
  });

  it('renders every item as one card link and one hotspot with the same href/target/rel', () => {
    const { container } = render(<LookbookLayout outfit={samplePublicOutfit} />);
    for (const item of samplePublicOutfit.items) {
      const links = Array.from(container.querySelectorAll<HTMLAnchorElement>(`a[data-item-id="${item.id}"]`));
      expect(links).toHaveLength(2);
      for (const a of links) {
        expect(a).toHaveAttribute('href', item.affiliateUrl);
        expect(a).toHaveAttribute('target', '_blank');
        expect(a).toHaveAttribute('rel', REL);
      }
      expect(screen.getByLabelText(item.name)).toHaveAttribute('data-hotspot');
      expect(screen.getByRole('img', { name: item.name })).toBeInTheDocument();
    }
  });

  it('positions hotspots from the anchor percentages', () => {
    render(<LookbookLayout outfit={samplePublicOutfit} />);
    const tee = samplePublicOutfit.items[0]!;
    expect(screen.getByLabelText(tee.name)).toHaveStyle({ left: `${tee.anchor.x}%`, top: `${tee.anchor.y}%` });
  });

  it('puts items in the column of their side', () => {
    const { container } = render(<LookbookLayout outfit={samplePublicOutfit} />);
    const leftNames = within(container.querySelector<HTMLElement>('[data-side="left"]')!)
      .getAllByRole('heading')
      .map((h) => h.textContent);
    expect(leftNames).toEqual(['Ao thun in chu', 'Quan short jean rach', 'Giay sneaker']);
    expect(container.querySelectorAll('[data-side="right"] li')).toHaveLength(3);
  });

  it('uses h1 for the title and h2 for items by default', () => {
    render(<LookbookLayout outfit={samplePublicOutfit} />);
    expect(screen.getByRole('heading', { level: 1, name: samplePublicOutfit.title })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(6);
  });

  it('uses h2 for the title and h3 for items in preview mode', () => {
    render(<LookbookLayout outfit={samplePublicOutfit} headingLevel="h2" />);
    expect(screen.getByRole('heading', { level: 2, name: samplePublicOutfit.title })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(6);
  });

  it('keeps an unlinked item visible without href, target or keyboard navigation', () => {
    const first = samplePublicOutfit.items[0]!;
    const outfit: PublicOutfitDto = { ...samplePublicOutfit, items: [{ ...first, affiliateUrl: '' }] };
    const { container } = render(<LookbookLayout outfit={outfit} />);
    for (const a of container.querySelectorAll<HTMLAnchorElement>(`a[data-item-id="${first.id}"]`)) {
      expect(a).not.toHaveAttribute('href');
      expect(a).toHaveAttribute('tabindex', '-1');
      expect(a).toHaveAttribute('aria-disabled', 'true');
      expect(a).not.toHaveAttribute('target');
    }
  });

  it('reserves model image size from the DTO and draws the connector overlay as decorative', () => {
    const { container } = render(<LookbookLayout outfit={samplePublicOutfit} />);
    const model = screen.getByRole('img', { name: samplePublicOutfit.title });
    expect(model).toHaveAttribute('width', String(samplePublicOutfit.modelImage.width));
    expect(model).toHaveAttribute('height', String(samplePublicOutfit.modelImage.height));
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});
