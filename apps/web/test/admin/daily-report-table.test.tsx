import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { DailyReportRowDto } from '@under30ss/shared';
import { DailyReportTable, potentialCommissionText } from '@/components/admin/alerts/daily-report-table';
import { dailyReport } from './alerts-fixtures';

const rows = dailyReport.report!.rows;
const hrefForSort = (sort: string) => `/admin/alerts?view=daily&sort=${sort}`;

describe('DailyReportTable', () => {
  it('sorts through server links on the column titles and marks the active one', () => {
    render(<DailyReportTable rows={rows} sort="soldDelta" hrefForSort={hrefForSort} />);
    expect(screen.getByRole('link', { name: 'Mã' })).toHaveAttribute('href', '/admin/alerts?view=daily&sort=code');
    expect(screen.getByRole('link', { name: 'Giá trước → sau' })).toHaveAttribute('href', '/admin/alerts?view=daily&sort=priceChange');
    expect(screen.getByRole('columnheader', { name: /Đã bán trước → sau/ })).toHaveAttribute('aria-sort', 'descending');
    expect(screen.getByRole('columnheader', { name: 'Hoa hồng tiềm năng (ước tính theo số bán toàn shop)' })).toBeInTheDocument();
  });

  it('shows before → after with the change, virtual stock and the product search link', () => {
    render(<DailyReportTable rows={rows} sort="code" hrefForSort={hrefForSort} />);
    expect(screen.getByText('200.000đ → 220.000đ (+10%)')).toBeInTheDocument();
    expect(screen.getByText('100 → 110 (+10)')).toBeInTheDocument();
    expect(screen.getByText('ảo')).toBeInTheDocument();
    expect(screen.getByText('45.000đ')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'AO01' })).toHaveAttribute('href', '/admin/products?q=AO01');
  });

  it('says the unit is unknown only when sales went up without a commission unit', () => {
    const row = (over: Partial<DailyReportRowDto>): DailyReportRowDto => ({ code: 'X', name: 'X', stockVirtual: false, publishedOutfitCount: 0, ...over });
    expect(potentialCommissionText(row({ soldDelta: 3 }))).toBe('chưa rõ đơn vị');
    expect(potentialCommissionText(row({ soldDelta: 0 }))).toBe('');
    expect(potentialCommissionText(row({ soldDelta: 3, commissionUnit: 'percent' }))).toBe('');
    expect(potentialCommissionText(row({ soldDelta: 3, commissionUnit: 'vnd', potentialCommission: 1500 }))).toBe('1.500đ');
  });

  it('has an empty row when the report holds no product', () => {
    render(<DailyReportTable rows={[]} sort="code" hrefForSort={hrefForSort} />);
    expect(screen.getByText('Báo cáo này không có sản phẩm nào')).toBeInTheDocument();
  });
});
