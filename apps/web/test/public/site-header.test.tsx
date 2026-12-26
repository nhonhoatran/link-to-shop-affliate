import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MotionProvider } from '@/components/motion/motion-provider';
import { buildPublicNavItems, type NavSettings } from '@/components/public/public-nav-items';
import { SiteHeader } from '@/components/public/site-header';

const { usePathname, useSearchParams } = vi.hoisted(() => ({ usePathname: vi.fn(), useSearchParams: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname, useSearchParams }));

beforeEach(() => {
  usePathname.mockReset().mockReturnValue('/looks');
  useSearchParams.mockReset().mockReturnValue(new URLSearchParams('q=ao'));
});

const renderHeader = (navSettings: NavSettings = {}) =>
  render(
    <MotionProvider>
      <SiteHeader siteName="Shop" navItems={buildPublicNavItems(navSettings)} />
    </MotionProvider>,
  );

describe('SiteHeader', () => {
  it('shows the brand and both nav links directly, marking the current page', () => {
    renderHeader();
    expect(screen.getByRole('link', { name: 'Shop' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Tất cả outfit' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Trang chủ' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('button', { name: 'Tìm kiếm' })).toHaveAttribute('type', 'submit');
    expect(screen.getByRole('search', { name: 'Tìm outfit, bộ sưu tập' })).toHaveAttribute('action', '/search');
    expect(screen.getByRole('search')).toHaveAttribute('method', 'get');
    const searchbox = screen.getByRole('searchbox', { name: 'Tìm outfit, bộ sưu tập' });
    expect(searchbox).toHaveAttribute('name', 'q');
    expect(searchbox).toHaveAttribute('placeholder', 'Tìm outfit, bộ sưu tập');
    expect(searchbox).toHaveAttribute('id', 'header-site-search');
    expect(searchbox).toHaveValue('');
    expect(screen.getAllByRole('link')).toHaveLength(3);
  });

  it('opens and closes the folded header with its button, the Escape key and a page change', () => {
    const view = renderHeader();
    const toggle = () => screen.getByRole('button', { name: /menu/i });
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(document.getElementById(toggle().getAttribute('aria-controls')!)).toContainElement(screen.getByRole('searchbox'));
    fireEvent.click(toggle());
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle());
    usePathname.mockReturnValue('/collections');
    view.rerender(
      <MotionProvider>
        <SiteHeader siteName="Shop" navItems={buildPublicNavItems({})} />
      </MotionProvider>,
    );
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
  });

  it('keeps the keyboard inside the open menu and gives the focus back on Escape', () => {
    render(
      <MotionProvider>
        <a href="#main">Skip</a>
        <SiteHeader siteName="Shop" navItems={buildPublicNavItems({})} />
        <main data-testid="page" />
      </MotionProvider>,
    );
    const toggle = screen.getByRole('button', { name: /menu/i });
    fireEvent.click(toggle);
    expect(screen.getByTestId('page')).toHaveAttribute('inert');
    expect(screen.getByText('Skip')).toHaveAttribute('inert');
    expect(toggle.closest('[inert]')).toBeNull();
    screen.getByRole('link', { name: 'Shop' }).focus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(toggle).toHaveFocus();
    expect(screen.getByTestId('page')).not.toHaveAttribute('inert');
    expect(screen.getByText('Skip')).not.toHaveAttribute('inert');
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole('link', { name: 'Tất cả outfit' }));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows the keyword being searched on the results page only', () => {
    usePathname.mockReturnValue('/search');
    useSearchParams.mockReturnValue(new URLSearchParams('q=ao+so+mi'));
    renderHeader();
    expect(screen.getByRole('searchbox', { name: 'Tìm outfit, bộ sưu tập' })).toHaveValue('ao so mi');
  });

  it('adds the collections link with the configured label when it is visible', () => {
    renderHeader({ collectionsNavVisible: true, collectionsLabel: 'Bộ sưu tập hè' });
    expect(screen.getByRole('link', { name: 'Bộ sưu tập hè' })).toHaveAttribute('href', '/collections');
    expect(screen.getAllByRole('link')).toHaveLength(4);
  });

  it('falls back to the default label, and hides the link when the nav is not visible', () => {
    const { unmount } = renderHeader({ collectionsNavVisible: true });
    expect(screen.getByRole('link', { name: 'Bộ sưu tập' })).toBeInTheDocument();
    unmount();
    renderHeader({ collectionsNavVisible: false, collectionsLabel: 'Bộ sưu tập' });
    expect(screen.queryByRole('link', { name: 'Bộ sưu tập' })).toBeNull();
  });

  it('keeps the collections link current on a collection detail page', () => {
    usePathname.mockReturnValue('/collections/summer');
    renderHeader({ collectionsNavVisible: true });
    expect(screen.getByRole('link', { name: 'Bộ sưu tập' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Trang chủ' })).not.toHaveAttribute('aria-current');
  });

  it('only matches the home link on the exact path', () => {
    usePathname.mockReturnValue('/');
    renderHeader({ collectionsNavVisible: true });
    expect(screen.getByRole('link', { name: 'Trang chủ' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Bộ sưu tập' })).not.toHaveAttribute('aria-current');
  });

  it('renders the header without a hiding transform', () => {
    const { container } = renderHeader();
    const header = container.querySelector('header');
    expect(header).not.toBeNull();
    expect(header?.getAttribute('style') ?? '').not.toMatch(/translateY\(-/);
  });
});
