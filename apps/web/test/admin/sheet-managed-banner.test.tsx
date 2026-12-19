import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SheetManagedBanner } from '@/components/admin/sheet-managed-banner';

describe('SheetManagedBanner', () => {
  it('tells the admin which outfit fields the Sheet will overwrite', () => {
    render(<SheetManagedBanner sheetKey="sheet:outfit:14" kind="outfit" />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Outfit này đồng bộ từ Google Sheet. Để đổi nội dung, cập nhật file ở cột “Bản HTML”. Trạng thái đăng được quản lý tại đây.',
    );
  });

  it('has its own sentence for collections', () => {
    render(<SheetManagedBanner sheetKey="sheet:collection:C01" kind="collection" />);
    expect(screen.getByRole('status')).toHaveTextContent(/^Bộ sưu tập này đồng bộ từ Google Sheet\./);
  });

  it('renders nothing for records the Sheet does not own', () => {
    const { container } = render(<SheetManagedBanner sheetKey={undefined} kind="outfit" />);
    expect(container).toBeEmptyDOMElement();
  });
});
