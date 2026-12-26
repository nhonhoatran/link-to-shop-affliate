import type { ProductImageRunDto, ProductImageStatus } from '@under30ss/shared';

export const IMAGE_STATUS_LABELS: Record<ProductImageStatus, string> = {
  uploaded: 'Đã tải lên',
  exists: 'Đã có',
  conflict: 'Trùng tên, khác hình',
  check: 'Cần kiểm tra',
  error: 'Lỗi',
};

export const POLL_LOST_MESSAGE = 'Mất liên lạc với máy chủ. Lượt lưu ảnh có thể vẫn đang chạy, tải lại trang để xem tiếp.';

export const isImageDone = (status: ProductImageStatus): boolean => status === 'uploaded' || status === 'exists';

export const describeRunProgress = ({ total, done }: ProductImageRunDto): string =>
  total === 0 ? 'Đang đọc danh sách sản phẩm trong Sheet…' : `Đang xử lý ${done}/${total} ảnh`;

export const describeRunResult = ({ status, total, done, counts }: ProductImageRunDto): string => {
  const saved = `Tải lên ${counts.uploaded} ảnh mới, ${counts.exists} ảnh đã có sẵn`;
  if (status === 'failed') return done > 0 ? `Đã xử lý ${done}/${total} ảnh trước khi dừng. ${saved}.` : '';
  if (total === 0) return 'Tab sản phẩm trong Sheet chưa có mã nào.';
  const problems = total - counts.uploaded - counts.exists;
  return problems > 0 ? `Xong. ${saved}, ${problems} ảnh cần xem lại.` : `Xong. ${saved}.`;
};
