import {
  PRODUCT_API_PATHS,
  PRODUCT_IMAGE_API_PATHS,
  productApiUrl,
  type AdminProductListResponse,
  type DriveConnectionDto,
  type LatestProductImageRunResponse,
  type ProductDto,
  type ProductUsageResponse,
} from '@under30ss/shared';
import { adminGet } from './admin-api';

export interface AdminProductListParams {
  q?: string | undefined;
  flashSale?: boolean | undefined;
  page: number;
}

export const getAdminProductList = ({ q, flashSale, page }: AdminProductListParams) => {
  const params = new URLSearchParams({ page: String(page) });
  if (q) params.set('q', q);
  if (flashSale) params.set('flashSale', 'true');
  return adminGet<AdminProductListResponse>(`${PRODUCT_API_PATHS.products}?${params}`);
};

export const getAdminProduct = (id: string) => adminGet<ProductDto>(productApiUrl.byId(id));

export const getAdminProductUsage = (id: string) => adminGet<ProductUsageResponse>(productApiUrl.usage(id));

export const getDriveConnection = () => adminGet<DriveConnectionDto>(PRODUCT_IMAGE_API_PATHS.drive);

export const getLatestProductImageRun = () => adminGet<LatestProductImageRunResponse>(PRODUCT_IMAGE_API_PATHS.latestRun);
