import {
  GOOGLE_SHEET_SYNC_PATHS,
  PRODUCT_API_PATHS,
  type GoogleSheetSyncStatus,
  productApiUrl,
  type AdminProductListResponse,
  type ProductDto,
  type ProductUsageResponse,
} from '@under30ss/shared';
import { unstable_rethrow } from 'next/navigation';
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

/**
 * Whether the API can read the Google Sheet directly. Not signed in still goes to the login page (adminGet);
 * any other failure counts as "not available": the pasted-text import must keep working when this lookup does not.
 */
export const getGoogleSheetSyncStatus = async (): Promise<GoogleSheetSyncStatus | null> => {
  try {
    return await adminGet<GoogleSheetSyncStatus>(GOOGLE_SHEET_SYNC_PATHS.status);
  } catch (error) {
    // redirect(), notFound() and other Next control-flow errors must keep travelling to the framework.
    unstable_rethrow(error);
    return null;
  }
};
