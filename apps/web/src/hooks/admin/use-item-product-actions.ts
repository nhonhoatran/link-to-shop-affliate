'use client';

import { useState } from 'react';
import {
  catalogueItemFields,
  MEDIA_FROM_URL_PATH,
  normalizeProductCode,
  productApiUrl,
  type MediaFromUrlRequest,
  type MediaUploadResponse,
  type ProductDto,
} from '@under30ss/shared';
import { describeApiFailure } from '@/components/admin/describe-api-failure';
import { ApiError, apiFetch } from '@/lib/api-client-browser';
import type { EditorItem, ItemPatch } from './editor-item';
import { useRedirectOnUnauthorized } from './use-redirect-on-unauthorized';

export const PRODUCT_NOT_IN_CATALOGUE = 'Chưa có mã này trong danh mục';
export const PRODUCT_CODE_REQUIRED = 'Nhập mã SP trước khi điền từ danh mục';

/** A default name ("Món 3") or an empty one is safe to replace with the catalogue name. */
const hasPlaceholderName = (name: string): boolean => !name.trim() || /^Món \d+$/.test(name.trim());

/** Item fields a catalogue row fills; the name only when the operator has not typed one. */
export const patchFromProduct = (item: EditorItem, product: ProductDto): ItemPatch => {
  // Same rule the server applies when a product is saved: no catalogue price clears the item price.
  const fields = catalogueItemFields(product);
  return {
    productCode: product.code,
    price: fields.price === undefined ? '' : String(fields.price),
    isFlashSale: fields.isFlashSale,
    ...(fields.affiliateUrl ? { affiliateUrl: fields.affiliateUrl } : {}),
    ...(hasPlaceholderName(item.name) ? { name: product.name.slice(0, 80) } : {}),
  };
};

/** "Điền từ danh mục" and "Dùng ảnh shop" for the item form; both are admin API calls that can fail. */
export function useItemProductActions(item: EditorItem, onChange: (patch: ItemPatch) => void) {
  const redirectToLogin = useRedirectOnUnauthorized();
  const [filling, setFilling] = useState(false);
  const [importing, setImporting] = useState(false);
  const [shopImageUrl, setShopImageUrl] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | undefined>();
  /** The code field is what is wrong (empty), so it is marked invalid instead of showing a loose message. */
  const [codeError, setCodeError] = useState<string | undefined>();

  const fillFromCatalogue = async () => {
    const code = normalizeProductCode(item.productCode);
    setMessage('');
    setError(undefined);
    setCodeError(undefined);
    if (!code) {
      setCodeError(PRODUCT_CODE_REQUIRED);
      return;
    }
    setFilling(true);
    try {
      const product = await apiFetch<ProductDto>(productApiUrl.byCode(code));
      onChange(patchFromProduct(item, product));
      setShopImageUrl(product.imageUrl ?? '');
      setMessage(`Đã điền từ danh mục: ${product.name}`);
    } catch (err) {
      if (redirectToLogin(err)) return;
      setShopImageUrl('');
      setError(err instanceof ApiError && err.isNotFound ? PRODUCT_NOT_IN_CATALOGUE : describeApiFailure(err).message);
    } finally {
      setFilling(false);
    }
  };

  const useShopImage = async () => {
    setMessage('');
    setError(undefined);
    setImporting(true);
    try {
      const request: MediaFromUrlRequest = { url: shopImageUrl, kind: 'item' };
      const image = await apiFetch<MediaUploadResponse>(MEDIA_FROM_URL_PATH, { method: 'POST', json: request });
      onChange({ image });
      setMessage('Đã dùng ảnh shop cho món này');
    } catch (err) {
      if (redirectToLogin(err)) return;
      const failure = describeApiFailure(err);
      setError(failure.fields.url ?? failure.message);
    } finally {
      setImporting(false);
    }
  };

  return { filling, importing, hasShopImage: shopImageUrl !== '', message, error, codeError, fillFromCatalogue, useShopImage };
}
