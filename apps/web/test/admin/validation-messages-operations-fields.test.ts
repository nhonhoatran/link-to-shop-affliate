import { opsContentSchema, outfitItemSchema, outfitUpdateSchema, productInputSchema } from '@under30ss/shared';
import { describe, expect, it } from 'vitest';
import { issuesToFieldErrors } from '@/components/admin/validation-messages';

const image = { key: 'public/item/a.webp', width: 10, height: 10 };
const item = { id: 'i1', name: 'Áo', image, side: 'left', order: 0, affiliateUrl: '' };
const errorsOf = (result: { success: boolean; error?: { issues: never[] } }) =>
  issuesToFieldErrors(result.success ? [] : (result.error?.issues ?? []));

describe('Vietnamese messages for operations fields', () => {
  it('explains product code, price and outfit number', () => {
    expect(errorsOf(outfitItemSchema.safeParse({ ...item, productCode: 'p23' }) as never)).toEqual({
      productCode: 'Mã SP chỉ gồm chữ in hoa, số, dấu chấm, gạch ngang hoặc gạch dưới (tối đa 32 ký tự)',
    });
    expect(errorsOf(outfitItemSchema.safeParse({ ...item, price: 0 }) as never)).toEqual({
      price: 'Nhập giá là số nguyên lớn hơn 0 (đồng)',
    });
    const outfit = { slug: 'a', title: 'A', modelImage: image, status: 'draft', items: [], number: 0 };
    expect(errorsOf(outfitUpdateSchema.safeParse(outfit) as never)).toEqual({
      number: 'Nhập mã outfit là số nguyên từ 1 đến 999999',
    });
  });

  it('explains TikTok link, post date and catalogue fields', () => {
    expect(errorsOf(opsContentSchema.safeParse({ tiktokUrl: 'https://example.com', postedAt: '2026-13-01' }) as never)).toEqual({
      tiktokUrl: 'Link phải là địa chỉ https:// của tiktok.com',
      postedAt: 'Ngày đăng không hợp lệ',
    });
    const product = { code: 'P1', name: 'Áo', affiliateUrl: '', imageUrl: 'http://x.test/a.jpg', stock: -1 };
    expect(errorsOf(productInputSchema.safeParse(product) as never)).toEqual({
      imageUrl: 'Link ảnh phải là địa chỉ https:// hợp lệ',
      stock: 'Nhập số nguyên từ 0 trở lên',
    });
    const percent = { code: 'P1', name: 'Áo', affiliateUrl: '', commissionValue: 120, commissionUnit: 'percent' };
    expect(errorsOf(productInputSchema.safeParse(percent) as never)).toEqual({
      commissionValue: 'Hoa hồng theo phần trăm không vượt quá 100',
    });
  });
});
