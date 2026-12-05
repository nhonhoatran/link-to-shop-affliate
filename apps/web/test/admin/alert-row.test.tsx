import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AdminAlertDto } from '@under30ss/shared';
import { AlertRow, outfitsOf } from '@/components/admin/alerts/alert-row';
import { sheetTabNames } from '@/components/admin/alerts/alerts-format';
import { sheetRowAlert, stockAlert } from './alerts-fixtures';

const renderRow = (alert: AdminAlertDto) =>
  render(
    <table>
      <tbody>
        <AlertRow alert={alert} tabNames={sheetTabNames(undefined)} timeZone="Asia/Ho_Chi_Minh" />
      </tbody>
    </table>,
  );

describe('AlertRow', () => {
  it('labels the severity in words and builds the fix from the configured Sheet tab and row', () => {
    renderRow(sheetRowAlert());
    expect(screen.getByText('Nghiêm trọng')).toBeInTheDocument();
    expect(screen.getByText('Thiếu ảnh mẫu')).toBeInTheDocument();
    expect(screen.getByText(/Cách sửa: Mở Sheet tab “1\. outfit”, dòng 7/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '#7' })).toHaveAttribute('href', '/admin/outfits/o7');
    const sheet = screen.getByRole('link', { name: 'Mở dòng trong Sheet' });
    expect(sheet).toHaveAttribute('href', 'https://docs.google.com/spreadsheets/d/abc/edit#gid=11&range=A7');
    expect(sheet).toHaveAttribute('target', '_blank');
    expect(sheet).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('shows no Sheet link without sheetRowHref and drops unsafe links', () => {
    renderRow(sheetRowAlert({ sheetRowHref: undefined, href: 'javascript:alert(1)' }));
    expect(screen.queryByRole('link', { name: 'Mở dòng trong Sheet' })).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('#7')).toBeInTheDocument();
  });

  it('only links a Sheet row on https docs.google.com and a subject inside this site', () => {
    renderRow(sheetRowAlert({ sheetRowHref: 'https://evil.example/spreadsheets/d/abc', href: 'https://evil.example/admin' }));
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('#7')).toBeInTheDocument();
  });

  it('prefers the API hint and lists the outfits holding an out-of-stock product with their status', () => {
    renderRow(stockAlert());
    expect(screen.getByText('Cảnh báo')).toBeInTheDocument();
    expect(screen.getByText('Cách sửa: Sản phẩm đang nằm trong outfit đã đăng')).toBeInTheDocument();
    expect(screen.getByText('Nằm trong 2 outfit:')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '#14 Đi biển' })).toHaveAttribute('href', '/admin/outfits/o1');
    expect(screen.getByRole('link', { name: 'Đi làm' })).toHaveAttribute('href', '/admin/outfits/o2');
    expect(screen.getByText('Đã đăng')).toBeInTheDocument();
    expect(screen.getByText('Bản nháp')).toBeInTheDocument();
  });

  it('names the Sheet tab without the cell range of the configured range', () => {
    expect(sheetTabNames({ outfitRange: "'1. outfit'!A1:Z", productRange: '0. product!A:Z', apiKeyHint: null })).toMatchObject({
      outfit: '1. outfit',
      product: '0. product',
    });
  });

  it('says when a resolved alert cleared itself', () => {
    renderRow(sheetRowAlert({ resolvedAt: '2026-12-05T04:00:00.000Z' }));
    expect(screen.getByText(/Đã tự hết:/)).toBeInTheDocument();
  });

  it('ignores details that are not an outfit list', () => {
    expect(outfitsOf({ details: { outfits: 'x' } })).toEqual([]);
    expect(outfitsOf({})).toEqual([]);
  });
});
