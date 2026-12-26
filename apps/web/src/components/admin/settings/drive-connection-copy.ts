import type { DriveConnectResult } from '@under30ss/shared';

export const CONNECT_RESULT_MESSAGES: Record<DriveConnectResult, string> = {
  connected: 'Kết nối xong. Qua trang Sản phẩm bấm “Lưu ảnh lên Drive” để chạy.',
  denied: 'Chưa cấp quyền cho web. Bấm kết nối lại và đồng ý ở màn hình của Google.',
  expired: 'Lần đăng nhập này đã hết hạn. Bấm kết nối lại.',
  'no-folder': 'Chưa chọn thư mục. Bấm kết nối lại, chọn thư mục chứa ảnh sản phẩm rồi mới xác nhận.',
  'not-writable': 'Không thêm được file vào mục vừa chọn. Bấm kết nối lại và chọn một thư mục do tài khoản này sở hữu hoặc có quyền chỉnh sửa.',
  'bad-client': 'Google không nhận Client ID hoặc Client secret. Sao chép lại cả hai từ Google rồi kết nối lại.',
  'api-disabled': 'Chưa bật Google Drive API. Làm bước 2 trong hướng dẫn, đợi khoảng một phút rồi kết nối lại.',
  failed: 'Google chưa phản hồi đúng. Thử kết nối lại sau ít phút.',
};

export const RECONNECT_MESSAGE = 'Google không còn nhận kết nối cũ nên chưa lưu ảnh được. Bấm “Kết nối lại”.';
export const UNSAVED_MESSAGE = 'Có thay đổi chưa lưu. Bấm Lưu ở cuối trang trước, vì bước này sẽ chuyển qua trang của Google.';
export const CLIENT_NOT_SAVED_MESSAGE = 'Đã lưu cài đặt, trừ Client ID và Client secret. Bấm “Kết nối Google Drive” để lưu hai ô đó';
export const REVOKE_FAILED_MESSAGE =
  'Web đã xoá kết nối, nhưng chưa báo được cho Google. Vào myaccount.google.com/connections để gỡ quyền của ứng dụng.';
