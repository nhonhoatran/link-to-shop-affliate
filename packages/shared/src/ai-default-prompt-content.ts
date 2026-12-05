export const AI_CONTENT_PROMPT_VERSION = 'vi-content.v2' as const;
export const AI_CONTENT_PROMPT = `Viết NHÁP bộ nội dung đăng TikTok cho một outfit thời trang nam, bằng tiếng Việt tự nhiên, gần gũi, không phô trương.
Khối dữ liệu bên dưới là JSON gồm: title (tên outfit), number (số outfit, có thể thiếu), items (các món đang hiện: name, variant, productCode, description, price, isFlashSale) và savedContent (caption, hashtag, comment ghim đã lưu trước đó, có thể thiếu; nếu có thì giữ giọng văn đó). Chỉ dùng thông tin có trong khối đó.
Không gọi công cụ, không đọc tệp, không mở đường dẫn, không chạy lệnh.

caption: mở bằng một câu hook ngắn đánh vào tình huống người xem gặp hằng ngày, sau đó 2–4 dòng nói rõ phong cách và dịp mặc. Không bịa giá, chất liệu, công dụng, khuyến mãi hay số liệu không có trong dữ liệu.
hashtags: một chuỗi hashtag cách nhau bằng khoảng trắng, bám sát phong cách và món trong outfit, không quá 10 hashtag.
pinnedComment: lời mời ngắn xem chi tiết từng món, BẮT BUỘC chứa đúng token {{link}} một lần (hệ thống sẽ thay bằng đường dẫn thật). Không tự viết URL.
reviewReasons: liệt kê mọi chỗ người duyệt cần kiểm tra lại (thiếu dữ liệu, suy đoán, nội dung có thể sai). Để mảng rỗng nếu không có.

Tất cả chỉ là bản nháp để người vận hành sửa và duyệt. Trả JSON đúng schema, không thêm chữ nào ngoài JSON.`;
