/**
 * Trimmed copy of the five real tabs, shaped as the Sheets client returns them (header row first, cells as text,
 * `=IMAGE(...)` formulas kept). Later phases read it to test parsing and rules against realistic quirks:
 * "#14" outfit codes, Drive links, "50.3%" coordinates, a placeholder stock number and non-publish status words.
 */
export type SheetGrid = string[][];

const DRIVE = (id: string) => `https://drive.google.com/file/d/${id}/view?usp=sharing`;

export const SHEET_PRODUCT_TAB: SheetGrid = [
  ['Mã SP', 'Tên', 'Link affiliate', 'Ảnh', 'Giá', 'Đã bán', 'Tồn kho', 'Biến thể', 'Hoa hồng', 'Ghi chú'],
  ['P01', 'Áo blazer oversize', 'https://vt.tiktok.com/ZSaaaaaa1/', '=IMAGE("https://p16-oec-va.ibyteimg.com/p01.jpg")', '289.000đ', '1.250', '320', 'Đen, Be', '8%', ''],
  ['P02', 'Quần ống suông', 'https://vt.tiktok.com/ZSaaaaaa2/', '=IMAGE("https://p16-oec-va.ibyteimg.com/p02.jpg")', '199.000đ', '3.402', '8', 'Đen', '10%', ''],
  ['P03', 'Túi xách mini', 'https://vt.tiktok.com/ZSaaaaaa3/', '=IMAGE("https://p16-oec-va.ibyteimg.com/p03.jpg")', '159.000đ', '870', '19.987.542', '', '12.000đ', 'Số ảo'],
  ['P04', 'Giày sneaker trắng', 'https://vt.tiktok.com/ZSaaaaaa4/', '=IMAGE("https://p16-oec-va.ibyteimg.com/p04.jpg")', '459.000đ', '95', '0', '36, 37, 38', '6%', ''],
  ['P05', 'Kính mát', '', '', '99.000đ', '', '', '', '', 'Chưa có link'],
];

export const SHEET_OUTFIT_TAB: SheetGrid = [
  ['Mã outfit', 'Tên outfit', 'Ảnh mẫu', 'Link trang (dự kiến)', 'Bản HTML', 'Trạng thái', 'Ngày đăng', 'Số món (tự đếm)', 'Danh sách sản phẩm (tự tra)'],
  ['#14', 'Outfit đi làm công sở', DRIVE('1AbCdEfGhIjKlMnOpQrStUvWxYz012345'), 'under30ss.vn/14', '', 'Đã đăng', '03/12/2026', '3', 'P01, P02, P03'],
  ['#15', 'Outfit đi làm công sở', DRIVE('1AbCdEfGhIjKlMnOpQrStUvWxYz012345'), 'under30ss.vn/15', 'x.html', 'Đã làm HTML, chưa đăng', '', '3', 'P01, P02, P03'],
  ['#16', 'Outfit dạo phố', DRIVE('1ZyXwVuTsRqPoNmLkJiHgFeDcBa987654'), 'under30ss.vn/16', '', 'Chưa làm HTML, chưa đăng', '', '1', 'P04'],
];

export const SHEET_OUTFIT_PRODUCT_TAB: SheetGrid = [
  ['Mã outfit', 'Mã SP', 'Biến thể', 'Thứ tự', 'Tên hiển thị', 'Có trên lookbook', 'Bên', 'X', 'Y'],
  ['#14', 'P01', 'Đen', '1', 'Blazer', 'x', 'trái', '50.3%', '22.5%'],
  ['#14', 'P02', '', '2', 'Quần suông', 'x', 'phải', '48%', '61%'],
  ['#14', 'P03', '', '3', 'Túi mini', 'x', 'trái', '35.9%', '70%'],
  ['#15', 'P01', 'Đen', '1', 'Blazer', 'x', 'trái', '50.3%', '22.5%'],
  ['#15', 'P02', '', '2', 'Quần suông', 'x', 'phải', '48%', '61%'],
  ['#15', 'P03', '', '3', 'Túi mini', 'x', 'trái', '35.9%', '70%'],
  ['#16', 'P04', '36', '1', 'Sneaker', 'x', 'phải', '55%', '88%'],
];

export const SHEET_COLLECTION_TAB: SheetGrid = [
  ['Mã collection', 'Tên collection', 'Mô tả', 'Link trang (dự kiến)', 'Trạng thái', 'Các outfit (tự tra)', 'Số outfit (tự đếm)'],
  ['C01', 'Mùa đông', 'Outfit ấm áp cho ngày lạnh', 'under30ss.vn/mua-dong', 'Đang làm', '#14, #16', '2'],
];

export const SHEET_COLLECTION_OUTFIT_TAB: SheetGrid = [
  ['Mã collection', 'Mã outfit', 'Thứ tự trong collection', 'Tên collection (tự tra)', 'Tên outfit (tự tra)'],
  ['C01', '#14', '1', 'Mùa đông', 'Hong Kong 90s'],
  ['C01', '#16', '2', 'Mùa đông', ''],
];

export const REAL_SHEET_SAMPLE = {
  product: SHEET_PRODUCT_TAB,
  outfit: SHEET_OUTFIT_TAB,
  outfitProduct: SHEET_OUTFIT_PRODUCT_TAB,
  collection: SHEET_COLLECTION_TAB,
  collectionOutfit: SHEET_COLLECTION_OUTFIT_TAB,
} as const;
