import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AdminNav } from '@/components/admin/admin-nav';

const { pathname } = vi.hoisted(() => ({ pathname: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: pathname }));

const current = () => screen.getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page');

describe('AdminNav', () => {
  it('links the desktop token page and marks it active', () => {
    pathname.mockReturnValue('/admin/import-tokens');
    render(<AdminNav />);
    expect(current().map((link) => link.textContent)).toEqual(['Token nhập desktop']);
    expect(screen.getByRole('link', { name: 'Token nhập desktop' })).toHaveAttribute('href', '/admin/import-tokens');
  });
  it('marks only Tổng quan on /admin', () => {
    pathname.mockReturnValue('/admin');
    render(<AdminNav />);
    expect(current().map((link) => link.textContent)).toEqual(['Tổng quan']);
  });

  it('marks Outfit for the list, new and edit routes', () => {
    for (const path of ['/admin/outfits', '/admin/outfits/new', '/admin/outfits/abc123']) {
      pathname.mockReturnValue(path);
      const { unmount } = render(<AdminNav />);
      expect(current().map((link) => link.textContent)).toEqual(['Outfit']);
      unmount();
    }
  });

  it('marks Bộ sưu tập for the list, new and edit routes and keeps Outfit unmarked', () => {
    for (const path of ['/admin/collections', '/admin/collections/new', '/admin/collections/abc123']) {
      pathname.mockReturnValue(path);
      const { unmount } = render(<AdminNav />);
      expect(current().map((link) => link.textContent)).toEqual(['Bộ sưu tập']);
      unmount();
    }
    pathname.mockReturnValue('/admin');
    render(<AdminNav />);
    expect(screen.getByRole('link', { name: 'Bộ sưu tập' })).toHaveAttribute('href', '/admin/collections');
  });

  it('marks Trang chủ for the home editor and lists it right after Tổng quan', () => {
    pathname.mockReturnValue('/admin/home');
    render(<AdminNav />);
    expect(current().map((link) => link.textContent)).toEqual(['Trang chủ']);
    expect(screen.getByRole('link', { name: 'Trang chủ' })).toHaveAttribute('href', '/admin/home');
    expect(screen.getAllByRole('link').map((link) => link.textContent).slice(0, 2)).toEqual(['Tổng quan', 'Trang chủ']);
  });

  it('lists Đăng ký nhận tin after Bộ sưu tập and marks it on its route', () => {
    pathname.mockReturnValue('/admin/newsletter');
    render(<AdminNav />);
    expect(current().map((link) => link.textContent)).toEqual(['Đăng ký nhận tin']);
    const labels = screen.getAllByRole('link').map((link) => link.textContent);
    expect(labels.indexOf('Đăng ký nhận tin')).toBe(labels.indexOf('Bộ sưu tập') + 1);
    expect(screen.getByRole('link', { name: 'Đăng ký nhận tin' })).toHaveAttribute('href', '/admin/newsletter');
  });

  it('marks settings and users by prefix', () => {
    pathname.mockReturnValue('/admin/settings');
    const { unmount } = render(<AdminNav />);
    expect(current().map((link) => link.textContent)).toEqual(['Cài đặt']);
    unmount();
    pathname.mockReturnValue('/admin/users');
    render(<AdminNav />);
    expect(current().map((link) => link.textContent)).toEqual(['Quản trị viên']);
  });

  it('keeps each link readable by name (text is only hidden visually in rail mode)', () => {
    pathname.mockReturnValue('/admin');
    render(<AdminNav />);
    expect(screen.getByRole('link', { name: 'Cài đặt' })).toHaveAttribute('href', '/admin/settings');
    expect(screen.getByRole('link', { name: 'Cài đặt' })).toHaveAttribute('data-tip', 'Cài đặt');
  });

  it('accepts a different landmark label for the drawer', () => {
    pathname.mockReturnValue('/admin');
    render(<AdminNav label="Điều hướng quản trị" />);
    expect(screen.getByRole('navigation', { name: 'Điều hướng quản trị' })).toBeInTheDocument();
  });
});

describe('AdminNav AI history', () => {
  it('links the AI history page and marks it active', () => {
    pathname.mockReturnValue('/admin/ai-jobs');
    render(<AdminNav />);
    expect(current().map((link) => link.textContent)).toEqual(['Lịch sử AI']);
    expect(screen.getByRole('link', { name: 'Lịch sử AI' })).toHaveAttribute('href', '/admin/ai-jobs');
  });
});
