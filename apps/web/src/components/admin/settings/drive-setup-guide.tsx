import { CopyTextButton } from '../copy-text-button';
import styles from './settings-drive-connection.module.css';

const CREATE_APP_URL = 'https://console.cloud.google.com/auth/overview/personal';
const ENABLE_APIS_URL = 'https://console.cloud.google.com/flows/enableapi?apiid=drive.googleapis.com,picker.googleapis.com';

/** Button and field names are quoted as Google shows them, in English. */
export function DriveSetupGuide({ redirectUri }: { redirectUri: string }) {
  return (
    <ol className={styles.steps}>
      <li>
        Mở{' '}
        <a href={CREATE_APP_URL} target="_blank" rel="noopener noreferrer">trang tạo ứng dụng của Google</a>{' '}
        bằng tài khoản đang giữ thư mục ảnh. Chọn “Web application”, dán địa chỉ dưới đây vào “Authorized redirect URIs” rồi bấm “Continue”.
        <code className={styles.uri}>{redirectUri}</code>
        <CopyTextButton text={redirectUri} label="Sao chép địa chỉ" />
      </li>
      <li>
        <a href={ENABLE_APIS_URL} target="_blank" rel="noopener noreferrer">Bật Google Drive API và Google Picker API</a>{' '}
        cho đúng project vừa tạo (thường tên là personal-mode-app).
      </li>
      <li>Dán “Client ID” và “Client secret” Google vừa cấp vào hai ô dưới.</li>
      <li>
        Bấm “Kết nối Google Drive”, đăng nhập rồi chọn thư mục ảnh sản phẩm. Thư mục cần chia sẻ “Bất kỳ ai có đường liên kết” (Người xem) để web thấy ảnh cũ và không tải trùng.
      </li>
    </ol>
  );
}
