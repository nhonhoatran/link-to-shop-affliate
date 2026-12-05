import type { PosterImportStatus } from '@under30ss/shared';
import { AI_JOB_STATUS_LABEL } from '../ai/ai-copy';

export const AI_IMPORT_TITLE = 'Nhập poster (AI)';
export const AI_IMPORT_REVIEW_TITLE = 'Duyệt poster';
export const AI_IMPORT_BACK_LABEL = 'Về danh sách poster';

export const POSTER_STATUS_LABEL: Record<PosterImportStatus, string> = {
  pending: AI_JOB_STATUS_LABEL.pending,
  running: AI_JOB_STATUS_LABEL.running,
  review: 'Cần duyệt',
  created: 'Đã tạo nháp',
  failed: AI_JOB_STATUS_LABEL.failed,
  cancelled: AI_JOB_STATUS_LABEL.cancelled,
};

export const POSTER_LIST_EMPTY = 'Chưa có poster nào. Chọn ảnh poster ở trên để bắt đầu.';
export const POSTER_LIST_NO_MATCH = 'Không có poster nào khớp bộ lọc.';
export const POSTER_ROW_NO_NAME = 'Poster chưa có tên tệp';
export const POSTER_THUMB_GONE = 'Ảnh đã hết hạn lưu';
export const POSTER_REVIEW_LABEL = 'Duyệt';

export const UPLOAD_TITLE = 'Tải poster lên';
export const UPLOAD_LABEL = 'Chọn poster';
export const UPLOAD_HINT = 'Kéo nhiều poster vào đây hoặc bấm để chọn. Mỗi ảnh được phân tích riêng.';
export const uploadBatchLimit = (max: number): string => `Mỗi lần chọn tối đa ${max} poster.`;
export const uploadFileError = (name: string, message: string): string => `${name}: ${message}`;
export const uploadSkipped = (names: string[]): string => `Đã dừng tải. Chưa gửi: ${names.join(', ')}`;

export const posterItemCount = (count: number | null): string => (count === null ? '' : `${count} món`);
export const posterReasonCount = (count: number): string => (count > 0 ? `${count} điểm cần kiểm tra` : '');

export const REVIEW_REASONS_TITLE = 'Điểm AI yêu cầu kiểm tra';
export const ITEM_REASONS_TITLE = 'AI yêu cầu kiểm tra món này';
export const REVIEW_CROP_WARNING = 'Crop chỉ cắt vùng hình chữ nhật. Mũi tên hoặc chữ đè lên quần áo vẫn còn trong ảnh, cần kiểm tra trước khi đăng.';

export const SAVE_LABEL = 'Lưu bản nháp';
export const APPLY_LABEL = 'Tạo nháp trên website';
export const APPLY_PENDING_LABEL = 'Đang tạo…';
export const SAVED_TOAST = 'Đã lưu bản nháp poster';
export const APPLIED_TOAST = 'Đã tạo outfit và bộ sưu tập nháp';
export const OPEN_OUTFIT_LABEL = 'Mở outfit nháp';
export const OPEN_COLLECTION_LABEL = 'Mở bộ sưu tập nháp';
export const LOCKED_DONE = 'Đã tạo nháp trên website. Tiếp tục chỉnh và đăng bằng trang quản trị.';
export const LOCKED_PENDING = 'Lần tạo nháp trước chưa xong nên bản nháp bị khoá. Bấm tạo lại để đối soát với website.';
export const RETRY_APPLY_LABEL = 'Tạo lại để hoàn tất';
export const SOURCE_GONE = 'Ảnh gốc đã hết hạn lưu. Tải lại poster ở trang danh sách rồi duyệt lại.';
export const SOURCE_CLEANED = 'Ảnh gốc đã được dọn sau khi tạo nháp.';
export const REVISION_STALE_RELOAD = 'Tải lại trang';
export const REVIEW_FIXES_NEEDED = 'Chưa tạo được: kiểm tra các mục báo lỗi';
export const SAVE_FIXES_NEEDED = 'Chưa lưu được: kiểm tra các mục báo lỗi';

export const PANEL_INFO = 'Thông tin outfit';
export const PANEL_COLLECTION = 'Bộ sưu tập';
export const PANEL_MODEL_CROP = 'Vùng người mẫu trên poster';
export const PANEL_ITEMS = (count: number): string => `Món trong outfit (${count})`;
export const PANEL_ITEM_DETAIL = 'Chi tiết món';
export const PANEL_SOURCE = 'Poster gốc';
export const TAB_LABELS = { info: 'Thông tin', items: 'Món đồ', preview: 'Poster' } as const;
export const TABS_LABEL = 'Các phần của bản nháp poster';

export const FIELD = {
  title: 'Tên outfit',
  slug: 'Đường dẫn (slug)',
  seo: 'Mô tả SEO',
  collectionName: 'Tên bộ sưu tập',
  collectionSlug: 'Đường dẫn bộ sưu tập (slug)',
  collectionDescription: 'Mô tả bộ sưu tập',
  itemName: 'Tên món',
  itemSubtitle: 'Dòng phụ',
  itemDescription: 'Mô tả món',
  itemLink: 'Link affiliate',
  itemSide: 'Cột sản phẩm',
  itemOrder: 'Thứ tự trong cột (từ 1)',
} as const;
const SLUG_TAKEN_HINT = 'Đổi slug nếu website báo trùng.';
/** The slug follows the name only until it is edited by hand (or the AI wrote one that differs). */
export const slugHint = (followsName: boolean): string => (followsName ? `Tự tạo từ tên, có thể sửa. ${SLUG_TAKEN_HINT}` : SLUG_TAKEN_HINT);
export const COVER_HINT = 'Ảnh người mẫu làm ảnh bìa bộ sưu tập. Outfit và bộ sưu tập đều được tạo ở trạng thái nháp.';
export const LINK_HINT = 'Không bắt buộc. Nếu có link, dùng địa chỉ https://';

export const CROP_LABELS = { x: 'Trái (%)', y: 'Trên (%)', width: 'Rộng (%)', height: 'Cao (%)' } as const;
export const CROP_EMPTY = 'Chưa xác định vùng. Giữ toàn bộ ảnh rồi chỉnh lại toạ độ nếu cần.';
export const CROP_FULL = 'Giữ toàn bộ ảnh';
export const CROP_CLEAR = 'Bỏ vùng crop';
export const CROP_INVALID = 'Vùng ảnh phải nằm trong 0–100%, rộng và cao dương, không vượt mép ảnh';
export const CROP_PREVIEW_EMPTY = 'Chưa có vùng ảnh hợp lệ';
export const ITEM_CROP_LABEL = 'Vùng ảnh món trên poster';
export const ITEM_CROP_PREVIEW = 'Ảnh món sau crop';

export const ANCHOR_LABEL = 'Điểm nối trên poster';
export const ANCHOR_HINT = 'Toạ độ theo poster gốc đã xoay đúng chiều. Để trống nếu chưa xác định được.';
export const ANCHOR_CLICK_HINT = 'Bấm lên poster để đặt điểm nối cho món đang chọn.';
export const ANCHOR_AT_CENTER = 'Đặt điểm ở giữa người mẫu';
export const ANCHOR_CLEAR = 'Bỏ điểm nối';
export const ANCHOR_X = 'Điểm nối X (%)';
export const ANCHOR_Y = 'Điểm nối Y (%)';
export const ANCHOR_OUTSIDE = 'Điểm nằm ngoài vùng người mẫu. Bỏ điểm hoặc sửa vùng ảnh';
export const anchorOnModel = (x: number, y: number): string => `Trên ảnh người mẫu: X ${x.toFixed(1)}% · Y ${y.toFixed(1)}%`;

export const ITEM_ADD_LABEL = 'Thêm món';
export const ITEM_REMOVE_LABEL = 'Xoá món';
export const ITEM_NONE = 'Chưa có món nào. Thêm món nếu poster có sản phẩm cần giới thiệu.';
export const ITEM_PICKER_LABEL = 'Chọn món để sửa';
export const ITEM_UNNAMED = 'Chưa đặt tên';
export const ITEM_SIDE_LEFT = 'Bên trái';
export const ITEM_SIDE_RIGHT = 'Bên phải';
export const ITEM_HAS_ERROR = 'Cần sửa';
export const itemRemoveTitle = 'Xoá món này?';
export const itemRemoveMessage = (name: string): string => `Món "${name || ITEM_UNNAMED}" sẽ bị xoá khỏi bản nháp. Bỏ thay đổi bằng cách không lưu.`;
export const itemRowLabel = (side: 'left' | 'right', order: number, name: string): string =>
  `${side === 'left' ? 'Trái' : 'Phải'} ${order + 1} · ${name || ITEM_UNNAMED}`;

export const LEAVE_TITLE = 'Rời trang khi chưa lưu?';
export const LEAVE_MESSAGE = 'Các thay đổi chưa lưu sẽ mất.';
export const SOURCE_ALT = 'Poster gốc đã xoay đúng chiều';
export const SOURCE_LEGEND = 'Khung nét liền là vùng của món đang chọn. Khung nét đứt là vùng người mẫu.';
export const anchorPinLabel = (name: string): string => `Điểm nối ${name || ITEM_UNNAMED}`;
