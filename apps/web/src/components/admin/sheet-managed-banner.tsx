import { FormError } from './field-error';

const MESSAGES = {
  outfit:
    'Outfit này đồng bộ từ Google Sheet. Để đổi nội dung, cập nhật file ở cột “Bản HTML”. Trạng thái đăng được quản lý tại đây.',
  collection:
    'Bộ sưu tập này đồng bộ từ Google Sheet. Tên, mô tả, ảnh bìa, trạng thái và danh sách outfit sẽ theo Sheet ở lượt đồng bộ sau — sửa trong Sheet.',
} as const;

/** Shown on an edit page when the Sheet automation owns the record, so hand edits are not lost by surprise. */
export function SheetManagedBanner({ sheetKey, kind }: { sheetKey: string | undefined; kind: keyof typeof MESSAGES }) {
  if (!sheetKey) return null;
  return <FormError tone="warning" message={MESSAGES[kind]} />;
}
