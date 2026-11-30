export const POSTER_PREVIEW_TITLE = 'Xem trước 1080 × 1920';
export const POSTER_PREVIEW_LABEL = 'Xem trước poster 1080 × 1920';
export const POSTER_CHECKS_TITLE = 'Kiểm tra trước khi xuất';
export const POSTER_FONT_NOTE = 'Font Be Vietnam Pro chưa tải xong nên poster đang dùng font dự phòng. Tải lại trang rồi xuất.';
export const POSTER_LOADING_IMAGES = 'Đang tải ảnh…';
export const POSTER_NO_PROBLEMS = 'Không có vấn đề nào. Có thể tải PNG.';
export const POSTER_BLOCK_TAG = 'Chặn xuất';
export const POSTER_WARNING_TAG = 'Cảnh báo';
export const POSTER_FLASH_CONFIRM_LABEL = 'Đã báo admin về giá flash sale';
export const POSTER_FLASH_CONFIRM_HINT = 'Có món đang là giá flash sale. Báo admin trước khi xuất để xác nhận giá còn đúng.';
export const POSTER_DOWNLOAD_LABEL = 'Tải PNG 1080 × 1920';
export const POSTER_DOWNLOADING_LABEL = 'Đang tạo PNG…';
export const posterDownloaded = (name: string): string => `Đã tải ${name}`;

/** Why the download button is disabled; read by the button through aria-describedby. */
export const POSTER_DISABLED_REASONS = {
  blocked: 'Còn lỗi chặn xuất, xem danh sách kiểm tra phía trên.',
  flashUnconfirmed: 'Tick xác nhận đã báo admin về giá flash sale trước khi xuất.',
} as const;
