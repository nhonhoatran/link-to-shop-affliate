export const AI_CONNECTION_TEST_PROMPT_VERSION = 'connection-test.v1' as const;
export const AI_CONNECTION_TEST_PROMPT = `Đây là bài kiểm tra kết nối. Không gọi công cụ, không đọc tệp, không chạy lệnh.
Chép lại đúng giá trị "echo" trong khối dữ liệu bên dưới và trả JSON {"ok": true, "echo": <giá trị đó>}. Không thêm chữ nào ngoài JSON.`;
