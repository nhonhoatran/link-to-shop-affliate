# Quy tắc nhập liệu Google Sheet

Tài liệu cho đội nhập liệu. Đọc trước khi sửa Sheet. Mỗi tab, mỗi cột, ví dụ đúng và sai, cách hiểu cảnh báo và cách sửa.

Cập nhật: 2026-12-05. Khớp với code tại thời điểm này (`apps/api/src/services/sheet-sync/`, `apps/api/src/services/sheet-import/`, `packages/shared/src/`).

## Contents

- [Năm tab và thứ tự đọc](#năm-tab-và-thứ-tự-đọc)
- [Quy tắc chung](#quy-tắc-chung)
- [Tab 0. product](#tab-0-product)
- [Tab 1. outfit](#tab-1-outfit)
- [Tab 2. outfit_product](#tab-2-outfit_product)
- [Tab 3. collection](#tab-3-collection)
- [Tab 4. collection_outfit](#tab-4-collection_outfit)
- [Cột Trạng thái](#cột-trạng-thái)
- [Ảnh bìa bộ sưu tập](#ảnh-bìa-bộ-sưu-tập)
- [Khi xoá dòng](#khi-xoá-dòng)
- [Giới hạn gỡ đăng](#giới-hạn-gỡ-đăng)
- [Trang Thống kê & cảnh báo](#trang-thống-kê--cảnh-báo)
- [Bảng loại cảnh báo](#bảng-loại-cảnh-báo)
- [Giới hạn và ngưỡng](#giới-hạn-và-ngưỡng)

## Năm tab và thứ tự đọc

Khi tự động đồng bộ đang bật, hệ thống đọc lại cả năm tab theo thứ tự dưới đây. Mỗi lượt đọc cả năm tab, mặc định cách 30 phút.

| Thứ tự | Tên tab mặc định | Dùng để | Cột bắt buộc |
|--------|------------------|---------|--------------|
| 1 | `0. product` | Danh mục sản phẩm (SP) | Mã SP |
| 2 | `1. outfit` | Outfit | Mã outfit, Tên outfit, Trạng thái |
| 3 | `2. outfit_product` | Món trong outfit (SP nào nằm trong outfit, vị trí X/Y) | Mã SP (và Mã outfit ở từng dòng) |
| 4 | `3. collection` | Bộ sưu tập (BST) | Mã collection, Tên collection, Trạng thái |
| 5 | `4. collection_outfit` | Outfit nào thuộc BST nào | Mã collection, Mã outfit |

- Tên tab có thể đổi trong **Cài đặt › Google Sheet**. Đổi tên tab trong Sheet mà không đổi trong Cài đặt thì hệ thống không đọc được tab đó.
- Tab sau dựa vào tab trước. Outfit cần SP có sẵn; BST chỉ đọc sau khi tab outfit đã đọc xong.
- Nếu một tab không đọc được (không có dòng tiêu đề, thiếu cột bắt buộc, hoặc cột Trạng thái trống ở mọi dòng), hệ thống không ghi gì ở tab đó và không gỡ đăng gì ở tab đó. Lỗi được báo ở trang cảnh báo.

## Quy tắc chung

| Quy tắc | Chi tiết |
|---------|----------|
| Dòng tiêu đề | Nằm trong vài dòng đầu của tab. Tên cột không phân biệt chữ hoa, chữ thường và dấu: "Mã outfit", "MÃ OUTFIT" và "ma outfit" đều được nhận |
| Cột thừa | Cột không nằm trong bảng dưới đây bị bỏ qua, không báo lỗi |
| Đổi tên cột bắt buộc | Hệ thống không nhận cột. Tab báo "không đọc được: thiếu cột …" và lượt đó dừng ở tab này |
| Dòng trống ở cuối | Bỏ qua |
| Dòng trống ở giữa bảng | Báo "Thiếu mã …" ở dòng đó. Trong lượt đó tab này không gỡ đăng gì (xem [Khi xoá dòng](#khi-xoá-dòng)) |
| Ô công thức | Ảnh dùng `=IMAGE("https://…")`. Link dùng `=HYPERLINK("https://…", "nhãn")` hoặc URL thô. Ở ô chữ (tên, mô tả, ghi chú), `=HYPERLINK` chỉ lấy phần nhãn, còn `=IMAGE` thành rỗng |
| Giới hạn đọc | Tối đa 5.000 dòng và 60 cột mỗi tab. Vượt thì tab báo lỗi đọc |
| Mã dòng | Mã outfit, mã collection và mã SP phải đúng định dạng ở từng tab. Mã trùng trong một tab làm mọi dòng trùng bị bỏ qua và báo lỗi |

## Tab 0. product

Một dòng là một sản phẩm. Mã SP là khoá: SP mới được tạo, SP cũ được cập nhật.

| Cột | Bắt buộc | Định dạng | Đúng | Sai |
|-----|----------|-----------|------|-----|
| Mã SP | Có | Chữ in hoa, số, `.`, `_`, `-`; tối đa 32 ký tự | `AO-001` | `ao 001`, `ÁO001` (có dấu) |
| Tên | Có khi tạo SP mới | Chữ | `Áo thun basic` | Để trống khi SP chưa có (báo "Thiếu tên sản phẩm (bắt buộc khi tạo mới)") |
| Link affiliate | Không, nên có | URL bắt đầu bằng `https://` | `https://…` | `http://…`, chữ không phải link |
| Ảnh | Không, nên có | `=IMAGE("https://…")` hoặc URL `https` thô | `=IMAGE("https://…/a.jpg")` | Ô hiện chữ `=IMAGE(…)` thay vì ảnh, khi chưa bật "Hiện công thức" (xem dưới) |
| Giá | Không | `289.000`, `289000`, `289k`, `1,2tr`, `289.000đ` | `289.000đ` | `abc`, `0` |
| Đã bán | Không | Số | `1250` | Chữ |
| Tồn kho | Không | Số nguyên | `12` | `còn ít` |
| Biến thể | Không | Chữ | `Đen / M` | |
| Hoa hồng | Không | `10%` (phần trăm) hoặc `15.000đ`, `15k` (đồng) | `10%` | `10` (số trơn: giá trị được giữ nhưng chưa dùng để tính, vì chưa rõ là % hay đ) |
| Ghi chú | Không | Chữ | `Có thể là số ảo` | |
| Flash sale | Không | `x`, `có`, `yes`, `1` là có. Trống hoặc `không` là không | `x` | |

Lưu ý:

- **Ảnh không hiện**: bật "Hiện công thức" (Ctrl+~ trên Windows, Mac và Chrome OS; hoặc tìm trong menu Google Sheets). Nếu không, cột Ảnh chỉ còn chữ `=IMAGE(…)` và hệ thống không đọc được link.
- **Tồn kho ảo**: xem [Giới hạn và ngưỡng](#giới-hạn-và-ngưỡng).
- **Xoá dòng SP**: hệ thống không xoá SP trên web. Xem [Khi xoá dòng](#khi-xoá-dòng).

## Tab 1. outfit

Một dòng là một outfit. Số outfit là khoá, dùng để nối với các tab khác và với link `/<số>`.

| Cột | Bắt buộc | Định dạng | Đúng | Sai |
|-----|----------|-----------|------|-----|
| Mã outfit | Có | `#14` hoặc `14`, số nguyên từ 1 đến 999.999 | `#14`, `14` | `#14a`, `A14`, trống |
| Tên outfit | Có | Chữ, tối đa 120 ký tự | `Set công sở xám` | Trống |
| Ảnh mẫu | Có khi tạo outfit mới | Link Google Drive dạng `https://drive.google.com/file/d/<mã file>/view`, file chia sẻ **"Bất kỳ ai có đường liên kết"** (quyền Người xem). Hoặc link ảnh `https` | Link Drive đã chia sẻ | Link Drive chỉ chia sẻ cho người trong công ty; link thư mục; ảnh `http://` |
| Link trang dự kiến | Không | Đường dẫn trang, ví dụ `under30ss.vn/14` hoặc `/14` | `/14` | Số khác mã outfit (chỉ báo "thông tin", không chặn) |
| Trạng thái | Có | Chữ trong danh sách "đã đăng" (xem [Cột Trạng thái](#cột-trạng-thái)) | `Đã đăng` | `Chưa đăng`, trống |
| Ngày đăng | Không | Ngày | | Hệ thống không đọc cột này. Ô này không đưa outfit lên web |
| Số món (tự đếm) | Không, chỉ đối chiếu | Công thức đếm dòng tab 2 | Giữ công thức | Gõ đè số. Nếu số khác số dòng thực tế, hệ thống báo "thông tin" |
| Bản HTML | Có | Link Google Drive tới file HTML, chia sẻ **"Bất kỳ ai có đường liên kết"**. File hiện nguyên trạng, không yêu cầu cấu trúc (xem [SOP](./sop-ops-workflow.md#nhập-từ-google-sheet)). Dòng trống ô này được bỏ qua | Link Drive đã chia sẻ | Link ảnh, link thư mục, file chưa chia sẻ |
| Danh sách sản phẩm (tự trả) | Không, chỉ tham khảo | Công thức | Giữ công thức | Hệ thống bỏ qua cột này |

Ảnh mẫu:

- Outfit đã có trên web, ô Ảnh mẫu trống: giữ ảnh đang có.
- Outfit đã có trên web, ô Ảnh mẫu sai hoặc không tải được: giữ ảnh đang có và báo cảnh báo.
- Outfit mới, không có ảnh mẫu hợp lệ: không tạo outfit, báo lỗi.

Outfit "Đã đăng" chỉ lên web khi đủ các điều kiện sau. Thiếu điều kiện nào thì outfit thành nháp và báo "Muốn đăng nhưng chưa đăng được: …":

- Có tên và ảnh mẫu.
- Có ít nhất một món hiển thị trên lookbook ("Outfit chưa có món nào hiện trên lookbook").
- Mọi món hiển thị đều có điểm neo X và Y ("thiếu điểm neo (X/Y) — outfit đã đăng cần điểm neo cho mọi món hiển thị").

Trùng và tên dài:

- Hai dòng cùng Mã outfit: cả hai bị bỏ qua, báo "Mã outfit #14 trùng ở các dòng 5, 9 — bỏ qua tất cả".
- Tên dài hơn 120 ký tự: dòng bị bỏ qua.
- Tên, ảnh mẫu và danh sách SP giống hệt một outfit khác: báo "Trùng nội dung" (chỉ để kiểm tra, vẫn ghi).

Outfit đã tạo tay trên web: nếu Mã outfit trùng với một outfit có sẵn, hệ thống liên kết với outfit đó (giữ ảnh hiện có). Từ đó Sheet quản lý tên, trạng thái và món. Hệ thống báo "thông tin" để ghi nhận.

## Tab 2. outfit_product

Một dòng là một SP nằm trong một outfit. Dòng này tạo hoặc cập nhật một món trong outfit.

| Cột | Bắt buộc | Định dạng | Đúng | Sai |
|-----|----------|-----------|------|-----|
| Mã outfit | Có (ở từng dòng) | Như tab 1 | `#14` | Số outfit không có trong tab 1 (báo "Mã outfit #N không có trong tab outfit") |
| Mã SP | Có | Mã SP có trong tab 0 | `AO-001` | Mã không có trong tab 0 (báo "không có trong danh mục") |
| Biến thể | Không | Chữ | `Đen / M` | |
| Thứ tự | Không | Số | `1`, `2` | Chữ (món xếp cuối) |
| Tên hiển thị | Không | Chữ, tối đa 80 ký tự | `Áo sơ mi trắng` | Quá dài |
| Có trên lookbook | Không, nhưng nên có | `x`, `có`, `yes`, `1` là có. Không, khác, hoặc trống là không | `x` | **Trống là ẩn món** (xem dưới) |
| Bên | Không | `trái`, `phải` (hoặc `left`, `right`) | `trái` | `giữa` |
| X | Có cùng Y | Tỉ lệ `0–1`, hoặc phần trăm `0–100%` | `50.3%`, `0.503`, `50,3%` | `150%` (vượt 100%), `nửa`. Lưu ý: `1` được hiểu là 100%, nên ghi `%` rõ ràng |
| Y | Có cùng X | Như X | `72.1%` | Chỉ có X mà không có Y |

Quy tắc:

- **Trống là ẩn món**: khi cột "Có trên lookbook" có trong tiêu đề, ô trống nghĩa là món không hiện. Muốn món hiện, ghi `x`.
- **Thiếu X hoặc Y**: món vẫn được ghi, nhưng báo "Thiếu X, Y nên chưa có điểm neo". Outfit đã đăng không đăng được khi còn món thiếu điểm neo.
- **Cặp Mã outfit + Mã SP trùng**: chỉ dòng đầu được dùng, dòng sau báo lỗi.
- **SP chưa có ảnh** (cột Ảnh trống ở tab 0): món không được tạo, báo "SP … chưa có ảnh nên chưa tạo được món".
- **Quá 30 món** trong một outfit: món dư bị bỏ qua, báo "Outfit đã có 30 món, bỏ qua SP …".
- **Xoá dòng món**: món do Sheet tạo sẽ bị xoá khỏi outfit. Món được thêm tay trên web được giữ nguyên.

## Tab 3. collection

Một dòng là một bộ sưu tập (BST). Mã collection là khoá, ví dụ `C01`.

| Cột | Bắt buộc | Định dạng | Đúng | Sai |
|-----|----------|-----------|------|-----|
| Mã collection | Có | Ví dụ `C01`, duy nhất trong tab | `C01` | Trống, trùng dòng khác |
| Tên collection | Có khi tạo BST mới | Chữ | `Mùa đông 2026` | Trống khi BST chưa có |
| Mô tả | Không | Chữ | | |
| Link trang dự kiến | Không | Đường dẫn trang, lấy đoạn cuối làm slug | `/mua-dong` | Đổi sau khi tạo (xem dưới) |
| Trạng thái | Có | Chữ trong danh sách "đã đăng" | `Đã đăng` | Trống |
| Các outfit (tự trả) | Không | Công thức | Giữ công thức | Hệ thống bỏ qua cột này |
| Số outfit (tự đếm) | Không, chỉ đối chiếu | Công thức đếm dòng tab 4 | Giữ công thức | Gõ đè số. Nếu khác số dòng thực tế, báo "thông tin" |

- **Link trang**: slug được đặt lúc tạo BST và giữ nguyên để không gãy link đã chia sẻ. Đổi "Link trang" sau đó chỉ tạo cảnh báo "Link trang … khác đường dẫn hiện tại … slug giữ nguyên".
- **Tên, mô tả, thành viên**: theo Sheet. Trạng thái chỉ đổi thành đăng khi đủ điều kiện, xem [Ảnh bìa bộ sưu tập](#ảnh-bìa-bộ-sưu-tập).
- **BST đăng khi**: có ảnh bìa và có ít nhất một outfit đã đăng trong BST. Thiếu một trong hai thì BST thành nháp và báo "Muốn đăng nhưng chưa đăng được: chưa có ảnh bìa … và chưa có outfit nào đã đăng".

## Tab 4. collection_outfit

Một dòng là một outfit trong một BST.

| Cột | Bắt buộc | Định dạng | Đúng | Sai |
|-----|----------|-----------|------|-----|
| Mã collection | Có | Mã có trong tab 3 | `C01` | Mã không có trong tab 3 |
| Mã outfit | Có | Số outfit đã có trên web | `#14` | Outfit chưa có trên web (báo "chưa có trên web") |
| Thứ tự trong collection | Không, nên có | Số | `1`, `2`, `3` | Chữ hoặc trống (xếp cuối danh sách, có báo) |
| Tên collection (tự trả) | Không | Công thức | Giữ công thức | Hệ thống bỏ qua cột này |
| Tên outfit (tự trả) | Không | Công thức | Giữ công thức | Hệ thống bỏ qua cột này |

- Trong một BST, outfit được xếp theo cột Thứ tự, dòng nào có thứ tự bằng nhau thì theo thứ tự dòng trong Sheet.
- Một outfit thuộc tối đa 24 BST. Vượt thì BST đó không thêm outfit, báo "đã thuộc tối đa số collection cho phép".
- Dòng hỏng mã ở tab 4 chặn gỡ outfit khỏi mọi BST trong lượt đó.
- Hiện trang BST trên web vẫn xếp outfit theo ngày cập nhật mới nhất, chưa theo cột Thứ tự. Thứ tự Sheet chỉ dùng để chọn ảnh bìa. Xem [Giới hạn và ngưỡng](#giới-hạn-và-ngưỡng).

## Cột Trạng thái

Cột Trạng thái ở tab 1 (outfit) và tab 3 (BST) quyết định đăng hay nháp.

### Quy tắc so khớp

- Một ô được coi là "đã đăng" khi nội dung khớp **toàn bộ** một trong các chữ trong danh sách.
- Trước khi so khớp, hệ thống bỏ dấu, chuyển thành chữ thường và gộp khoảng trắng thừa.
- Không so khớp một phần. "Chưa đăng" không bao giờ là "đã đăng".
- Dấu câu vẫn được giữ: `Đã đăng!` không khớp `Đã đăng`.

| Ô | Kết quả | Lý do |
|---|---------|-------|
| `Đã đăng` | Đăng | Khớp đúng chữ mặc định |
| `  đã   đăng ` | Đăng | Khác hoa thường và khoảng trắng thì vẫn khớp |
| `Da dang` | Đăng | Khớp sau khi bỏ dấu. Không nên dùng cách viết này vì dễ nhầm |
| `Đã đăng!` | Nháp | Có dấu chấm than, không khớp toàn bộ |
| `Chưa đăng` | Nháp | Không khớp |
| `Đã làm HTML, chưa đăng` | Nháp | Không khớp |
| `Đang làm` | Nháp | Không khớp |
| trống | Nháp, có cảnh báo "Trạng thái trống, coi là nháp" | Nếu outfit đang đăng, lượt này sẽ gỡ đăng (trong giới hạn) |

### Danh sách chữ "đã đăng"

- Chữ mặc định là `Đã đăng`. Chữ được sửa trong **Cài đặt › Tự động & cảnh báo**, mục "Chữ trong cột “Trạng thái” nghĩa là đã đăng". Tối đa 10 chữ, không trùng nhau, không để trống.
- Một danh sách dùng chung cho outfit và BST.
- Khi thêm chữ vào danh sách, cập nhật dropdown trong Sheet cho khớp.

### Tạo dropdown trong Google Sheets

Dropdown giúp không gõ sai. Tên menu có thể khác tuỳ ngôn ngữ giao diện Google Sheets.

1. Chọn các ô trong cột Trạng thái, từ dòng tiêu đề trở xuống của tab 1 (outfit) và tab 3 (collection).
2. Vào menu **Dữ liệu › Xác thực dữ liệu** (Data › Data validation).
3. Ở mục **Tiêu chí** (Criteria), chọn **Danh sách các mục** (Dropdown).
4. Nhập các chữ, cách nhau bằng dấu phẩy, ví dụ `Đã đăng, Chưa đăng, Đang làm`. Chữ đầu tiên phải đúng như trong Cài đặt.
5. Bật **Hiển thị dropdown trong ô** và chọn **Từ chối dữ liệu không hợp lệ** (Reject input).
6. Bấm **Lưu**.

Dropdown chỉ ngăn gõ sai, không thay thế việc chọn đúng chữ. "Chưa đăng" vẫn là một lựa chọn hợp lệ và sẽ không đăng.

## Ảnh bìa bộ sưu tập

Ảnh bìa được chọn tự động:

1. Lấy outfit đầu tiên trong BST theo cột Thứ tự (tab 4).
2. Nếu outfit đó chưa có ảnh mẫu thật (chỉ có ảnh giữ chỗ), chuyển sang outfit kế tiếp.
3. Lấy ảnh mẫu của outfit đó làm bìa.

Quy tắc thay bìa:

- Hệ thống chỉ thay bìa khi bìa hiện tại là bìa do hệ thống tự chọn trước đó.
- Bìa được chọn tay trên web được giữ nguyên, kể cả khi Sheet thay đổi.
- BST không có outfit nào có ảnh mẫu thật thì không có bìa, và không đăng được.

## Khi xoá dòng

Hệ thống không xoá gì trên web. Mọi thay đổi do dòng bị xoá đều là gỡ đăng hoặc gỡ liên kết, và đều có cảnh báo.

| Tab | Dòng bị xoá | Điều gì xảy ra trên web |
|-----|-------------|-------------------------|
| 0. product | SP | Không đổi gì. SP vẫn còn trên web |
| 1. outfit | Outfit | Outfit **không bị xoá**. Nếu đang đăng và cài đặt "Khi một dòng bị xoá khỏi Sheet" là **chuyển nháp** (mặc định), outfit thành nháp. Nếu đang là nháp thì giữ nguyên. Báo "Outfit #14 không còn dòng trong Sheet: đã gỡ đăng (chuyển nháp)" |
| 2. outfit_product | Dòng món | Món do Sheet tạo bị xoá khỏi outfit. Món thêm tay trên web được giữ |
| 3. collection | BST | BST không bị xoá. Nếu đang đăng và cài đặt là chuyển nháp, BST thành nháp |
| 4. collection_outfit | Dòng outfit trong BST | Outfit chỉ bị gỡ khỏi BST nếu chính hệ thống đã thêm outfit đó vào BST trước đó. Outfit thêm tay được giữ |

Ghi chú:

- Nếu tab đọc có dòng bị lỗi không đọc được mã, hệ thống không gỡ đăng outfit hay BST nào của tab đó trong lượt này.
- Xoá nhầm: khôi phục dòng trong Sheet (menu **Tệp › Lịch sử phiên bản** (File › Version history), hoặc hoàn tác). Lượt đồng bộ kế tiếp áp dụng lại trạng thái trong Sheet.
- Cài đặt "Khi một dòng bị xoá khỏi Sheet" có hai lựa chọn: **Chuyển về bản nháp** (mặc định) hoặc **Giữ nguyên** (không gỡ đăng, chỉ báo cảnh báo).

## Giới hạn gỡ đăng

Đây là chốt an toàn để một lỗi nhập hàng loạt không gỡ cả shop.

- Mỗi lượt chỉ được gỡ đăng tối đa **3** trang (outfit và BST cộng lại). Số này sửa được trong Cài đặt, mục "Chuyển về bản nháp tối đa mỗi lượt".
- Nếu lượt cần gỡ nhiều hơn số này, lượt đó **không gỡ cái nào** và báo cảnh báo nghiêm trọng `sheet-unpublish-blocked`:

  > Lượt này định gỡ đăng 5 outfit (#3, #7, …), vượt giới hạn còn lại 3/3 — đã không gỡ outfit nào. Kiểm tra cột Trạng thái trong Sheet; nếu đúng ý, tăng giới hạn trong Cài đặt rồi chạy lại

- Cách xử lý: mở Sheet, kiểm tra cột Trạng thái (lỗi thường là gõ sai, dán nhầm, hoặc xoá nhầm cả cột). Nếu thay đổi là đúng ý, tăng giới hạn trong Cài đặt rồi bấm **Chạy ngay**.
- Giới hạn tính riêng cho từng bước (outfit, rồi BST) nhưng dùng chung một ngân sách trong lượt. Nếu bước nào vượt giới hạn, bước đó không gỡ outfit (hoặc BST) nào, kể cả những cái đúng.

## Trang Thống kê & cảnh báo

Đường dẫn: `/admin/alerts`, mục **Thống kê & cảnh báo** trong menu admin.

| Thành phần | Nội dung |
|------------|----------|
| Huy hiệu trên menu | Số cảnh báo đang mở ở mức Nghiêm trọng và Cảnh báo. Trên 99 hiện "99+" |
| Ba chế độ xem | **Cảnh báo** (`view=alerts`), **Báo cáo ngày** (`view=daily`), **Lịch sử đồng bộ** (`view=runs`) |
| Bộ lọc | Nhóm (`group`), mức (`severity`), trạng thái (`state`: đang mở hoặc đã tự hết), ô tìm (`q`) |
| Dải trạng thái đầu trang | "Đang tắt tự động đồng bộ", "Dữ liệu từ Sheet đã cũ", "Đang có lượt chạy…" |
| Nút chạy tay | **Chạy ngay** (ghi lên web), **Chạy thử (không ghi)** (đọc Sheet, chỉ xem kết quả), **Chạy báo cáo ngày ngay** |

Mỗi dòng cảnh báo có:

- **Cách sửa**: nội dung hướng dẫn ngắn.
- **Mở dòng Sheet**: mở đúng tab và dòng trong Sheet (khi cảnh báo là về một dòng Sheet).
- **Mở trang sửa**: trang SP, outfit hoặc BST liên quan.

Mức cảnh báo:

| Mức | Ý nghĩa |
|-----|---------|
| Nghiêm trọng | Cần xử lý ngay, thường là thứ đang ảnh hưởng tới trang đã đăng |
| Cảnh báo | Nên xử lý trong ngày |
| Thông tin | Để biết, không bắt buộc sửa |

Trạng thái của cảnh báo:

- **Đang mở**: điều kiện vẫn đúng ở lượt gần nhất.
- **Đã tự hết**: lượt sau không còn thấy điều kiện đó. Cảnh báo tự đóng, không cần bấm gì.

Hiện chưa có nút "Bỏ qua" cảnh báo. Cảnh báo sai (nếu có) chỉ tự đóng khi điều kiện không còn đúng.

## Bảng loại cảnh báo

Mười hai loại cảnh báo. Tên loại (cột đầu) là mã dùng trong hệ thống và trong lịch sử đồng bộ. Thông báo là nội dung thực tế hiện trên trang.

### Dữ liệu Sheet

| Loại | Mức | Ý nghĩa | Thông báo (trích) | Cách sửa |
|------|-----|---------|-------------------|----------|
| `sheet-run-failed` | Nghiêm trọng | Cả lượt đồng bộ thất bại: không đọc được Sheet, sai API key, sai tên tab, hoặc vượt giới hạn vùng đọc | "Đồng bộ Sheet thất bại: …" (kèm lý do). Gợi ý: "Mở Cài đặt > Đồng bộ Google Sheet để kiểm tra link, API key và tên tab" | Vào Cài đặt, tab Google Sheet: kiểm tra link Sheet, API key và tên tab. Sau đó bấm **Chạy thử (không ghi)** để xem kết quả |
| `sheet-row-error` | Cảnh báo | Một dòng không ghi được. Dòng đó giữ nguyên trạng thái cũ trên web | Ví dụ: "Mã outfit "A14" không hợp lệ (ví dụ #14)", "Mã outfit #14 trùng ở các dòng 5, 9 — bỏ qua tất cả", "Mã SP … không có trong danh mục (tab sản phẩm)", "Thiếu tên outfit (cần để tạo outfit mới)", "Thiếu mã outfit" | Mở dòng trong Sheet (link trên cảnh báo), sửa đúng cột theo nội dung. Lượt sau tự áp dụng |
| `sheet-row-warning` | Cảnh báo hoặc Thông tin | Dòng vẫn được ghi, nhưng có điều chưa ổn. Mức Thông tin dành cho dòng đối chiếu hoặc ghi chú | Ví dụ: "Trạng thái trống, coi là nháp", "Muốn đăng nhưng chưa đăng được: …", "Thiếu X, Y nên chưa có điểm neo …", "Thứ tự trong collection thiếu hoặc không phải số — xếp cuối danh sách", "Số món (tự đếm) ghi 5 nhưng tab món có 4 dòng" (Thông tin) | Đọc nội dung và sửa nếu muốn outfit hoặc BST được đăng |
| `sheet-row-removed` | Cảnh báo | Outfit hoặc BST không còn dòng trong Sheet | "Outfit #14 không còn dòng trong Sheet: đã gỡ đăng (chuyển nháp)" | Nếu xoá nhầm: khôi phục dòng. Nếu xoá có chủ đích: không cần làm gì |
| `sheet-unpublish-blocked` | Nghiêm trọng | Lượt định gỡ đăng vượt giới hạn, nên **không gỡ gì** trong bước đó | "Lượt này định gỡ đăng N outfit (…), vượt giới hạn còn lại X/Y — đã không gỡ outfit nào. Kiểm tra cột Trạng thái trong Sheet…" | Kiểm tra cột Trạng thái. Nếu đúng ý, tăng giới hạn trong Cài đặt rồi bấm **Chạy ngay** (xem [Giới hạn gỡ đăng](#giới-hạn-gỡ-đăng)) |
| `sheet-duplicate-content` | Cảnh báo | Hai outfit có tên, ảnh mẫu và danh sách SP giống nhau | "Trùng nội dung (tên, ảnh mẫu, danh sách món) với outfit #3" | Đổi tên hoặc ảnh mẫu của một outfit, hoặc xoá outfit thừa |

### Link & ảnh

| Loại | Mức | Ý nghĩa | Thông báo (trích) | Cách sửa |
|------|-----|---------|-------------------|----------|
| `link-affiliate-dead` | Nghiêm trọng nếu SP đang nằm trong outfit đã đăng. Còn lại là Cảnh báo | Link affiliate không mở được (404, 410, hoặc tên miền không tồn tại), và lỗi liên tiếp đủ số ngày (mặc định 2) | "Link affiliate không còn mở được (lỗi 2 ngày liên tiếp)" | Mở link bằng tay. Nếu shop đã gỡ SP thì thay link trong tab 0. product |
| `link-source-image-dead` | Cảnh báo | Ảnh mẫu trong Sheet (Drive) không còn tải được, lỗi đủ số ngày | "Ảnh mẫu trong Sheet không còn tải được — lần đổi ảnh sau sẽ lỗi (lỗi 2 ngày liên tiếp)" | Kiểm tra file Drive đã chia sẻ "Bất kỳ ai có đường liên kết", hoặc dán lại link ảnh |
| `link-product-image-dead` | Thông tin | Ảnh SP ở nguồn không tải được. Trên web vẫn còn bản ảnh đã lưu | "Ảnh sản phẩm ở nguồn không còn tải được (web vẫn còn ảnh đã lưu) (lỗi 2 ngày liên tiếp)" | Không gấp. Cập nhật cột Ảnh trong tab 0. product khi tiện |

### Giá & lượt bán

| Loại | Mức | Ý nghĩa | Thông báo (trích) | Cách sửa |
|------|-----|---------|-------------------|----------|
| `price-changed` | Thông tin | Giá SP đổi đủ mạnh so với hôm trước (mặc định từ 10%, cả tăng và giảm) | "Giá đổi 289.000đ → 260.000đ (-10%)". Gợi ý nếu SP đang trong outfit đã đăng: "Giá trên outfit đã đăng sẽ theo giá mới sau lần đồng bộ kế tiếp" | Không cần làm gì. Kiểm tra lại giá trong tab 0. product nếu thấy sai |

### Tồn kho

| Loại | Mức | Ý nghĩa | Thông báo (trích) | Cách sửa |
|------|-----|---------|-------------------|----------|
| `stock-out` | Nghiêm trọng nếu SP nằm trong outfit đã đăng. Còn lại là Cảnh báo | Tồn kho bằng 0 | "Hết hàng". Gợi ý: "Sản phẩm đang nằm trong outfit đã đăng" | Cập nhật cột Tồn kho trong tab 0. product, hoặc gỡ SP khỏi outfit trong tab 2 nếu hết hàng thật |
| `stock-low` | Cảnh báo nếu SP nằm trong outfit đã đăng. Còn lại là Thông tin | Tồn kho lớn hơn 0 nhưng đến ngưỡng (mặc định từ 10 trở xuống) | "Sắp hết hàng (còn 4)" | Nhập thêm hàng hoặc cập nhật cột Tồn kho |

Mức của cảnh báo `stock-out` và `stock-low` và `link-affiliate-dead` phụ thuộc vào việc SP có nằm trong outfit đã đăng hay không. SP trong outfit nháp có mức thấp hơn.

## Giới hạn và ngưỡng

### Giới hạn của hệ thống

| Vấn đề | Điều cần biết |
|--------|---------------|
| TikTok chặn kiểm tra tự động | Khi shop chặn (403, 429, hết giờ chờ, trang xác minh), link được ghi là **chưa xác minh**, không phải link chết. Báo cáo ngày ghi nhãn "Link chưa xác minh" (gợi ý: "Shop chặn kiểm tra tự động; không tính là link chết"). Chỉ 404, 410 hoặc tên miền không tồn tại mới được tính là lỗi |
| Hoa hồng tiềm năng | Ước tính, không phải hoa hồng thật. Tính bằng số bán **tăng trong ngày của cả shop** nhân với hoa hồng của SP. Không phải đơn đi qua link của hệ thống. Nhãn hiện: "Hoa hồng tiềm năng (ước tính theo số bán toàn shop)". Hoa hồng nhập số trơn không có đơn vị hiện "chưa rõ đơn vị" và không được tính |
| Tồn kho ảo | Tồn kho từ mốc (mặc định 1.000.000) trở lên, hoặc ghi chú chứa "số ảo", được coi là số giữ chỗ. Hệ thống không so sánh và không báo hết hàng hay sắp hết hàng cho SP này |
| Thử lại ảnh lỗi | Ảnh tải lỗi chỉ thử lại sau số giờ mặc định (6 giờ). Mỗi lượt tải tối đa 20 ảnh, phần còn lại chờ lượt sau |
| Thứ tự trong BST | Trang BST trên web hiện outfit theo ngày cập nhật mới nhất. Cột Thứ tự chưa điều khiển thứ tự hiển thị |
| Cột Ngày đăng | Hệ thống không đọc cột này. Không đưa outfit lên web, không kiểm định dạng |
| Đổi tên tab hoặc cột | Phải đổi trong Cài đặt (tên tab) hoặc báo người phát triển (tên cột) |

### Ngưỡng sửa được trong Cài đặt

Mục **Cài đặt › Tự động & cảnh báo**. Giá trị mặc định dưới đây là giá trị ban đầu, không phải hằng số cố định.

| Mục | Mặc định | Ghi chú |
|-----|----------|---------|
| Đồng bộ lại sau mỗi | 30 phút | Khoảng giữa hai lượt đồng bộ tự động |
| Chuyển về bản nháp tối đa mỗi lượt | 3 | Giới hạn gỡ đăng |
| Tải ảnh tối đa mỗi lượt | 20 | |
| Ảnh tải lỗi thì thử lại sau | 6 giờ | Từ 1 đến 168 |
| Chạy báo cáo lúc | 7 giờ | Theo giờ Việt Nam. 0 là nửa đêm |
| Báo link chết sau | 2 ngày lỗi liên tiếp | |
| Báo sắp hết hàng khi tồn kho còn | 10 | Sản phẩm trở xuống |
| Tồn kho được coi là số ảo | 1.000.000 | Sản phẩm trở lên |
| Báo khi giá thay đổi từ | 10 % | |
| Giữ số liệu hằng ngày | 180 ngày | Áp dụng cho số liệu SP và báo cáo ngày |
| Giữ cảnh báo đã hết | 90 ngày | |
| Giữ lịch sử đồng bộ | 30 ngày | |

Từ khoá "số ảo" là chữ mặc định. Có thể thêm từ khoá khác trong cùng mục.

Chưa kiểm chứng: thời gian thực tế của một lượt đồng bộ với dữ liệu thật. Số liệu này sẽ được ghi sau khi bật trên server.
