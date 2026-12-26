import { z } from 'zod';

export const PRODUCT_IMAGE_API_PATHS = {
  drive: '/api/admin/product-images/drive',
  driveConnect: '/api/admin/product-images/drive/connect',
  driveCallback: '/api/admin/product-images/drive/callback',
  runs: '/api/admin/product-images/runs',
  latestRun: '/api/admin/product-images/runs/latest',
} as const;

export const MAX_PRODUCT_IMAGE_HOSTS = 20;
export const MAX_PRODUCT_IMAGE_CONCURRENCY = 10;

/** "media.routine.vn", or "*.ibyteimg.com" for every subdomain. */
const hostSchema = z.string().trim().toLowerCase().regex(/^(?:\*\.)?(?:[a-z0-9-]+\.)+[a-z]{2,}$/, 'Not a host name');

const FIELDS = {
  columnName: z.string().trim().min(1).max(100),
  allowedHosts: z.array(hostSchema).min(1).max(MAX_PRODUCT_IMAGE_HOSTS),
  jpegQuality: z.number().int().min(50).max(100),
  concurrency: z.number().int().min(1).max(MAX_PRODUCT_IMAGE_CONCURRENCY),
};

export const productImageSettingsSchema = z.object(FIELDS);
export type ProductImageSettings = z.infer<typeof productImageSettingsSchema>;

export const DEFAULT_PRODUCT_IMAGE_SETTINGS: ProductImageSettings = {
  columnName: 'Hình ảnh từ link',
  allowedHosts: ['*.ibyteimg.com', 'media.routine.vn'],
  jpegQuality: 95,
  concurrency: 5,
};

/** Reads stored (untrusted) values field by field: an invalid or missing one falls back to its default. */
export const resolveProductImageSettings = (raw: unknown): ProductImageSettings => {
  const source = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const resolved: Record<string, unknown> = { ...DEFAULT_PRODUCT_IMAGE_SETTINGS };
  for (const [key, schema] of Object.entries(FIELDS)) {
    const parsed = schema.safeParse(source[key]);
    if (parsed.success) resolved[key] = parsed.data;
  }
  return resolved as ProductImageSettings;
};

export const connectDriveRequestSchema = z.object({
  clientId: z.string().trim().max(200).regex(/^[A-Za-z0-9-]+\.apps\.googleusercontent\.com$/, 'Not a Google client ID'),
  // Absent keeps the saved secret of the same client ID.
  clientSecret: z.string().trim().min(10).max(200).optional(),
});
export type ConnectDriveRequest = z.infer<typeof connectDriveRequestSchema>;
export interface ConnectDriveResponse {
  /** Google's sign-in page; the browser goes there next. */
  url: string;
}

/** `?drive=` value the settings page gets back after the Google sign-in. */
export const DRIVE_CONNECT_RESULTS = ['connected', 'denied', 'expired', 'no-folder', 'not-writable', 'bad-client', 'api-disabled', 'failed'] as const;
export type DriveConnectResult = (typeof DRIVE_CONNECT_RESULTS)[number];

export interface DriveConnectionDto {
  clientId: string | null;
  hasClientSecret: boolean;
  /** Another app whose sign-in was started but not finished; its secret is saved too. */
  pendingClientId: string | null;
  connected: boolean;
  /** Google no longer accepts the saved sign-in. */
  needsReconnect: boolean;
  folder: { name: string; url: string } | null;
  /** To paste into the Google OAuth client. */
  redirectUri: string;
}
export interface DisconnectDriveResponse extends DriveConnectionDto {
  /** False when Google could not be told to forget the sign-in; the admin removes it in their Google account. */
  revoked: boolean;
}

export const PRODUCT_IMAGE_STATUSES = ['uploaded', 'exists', 'conflict', 'check', 'error'] as const;
export type ProductImageStatus = (typeof PRODUCT_IMAGE_STATUSES)[number];

export interface ProductImageResultDto {
  code: string;
  status: ProductImageStatus;
  message?: string;
  url?: string;
}

export const PRODUCT_IMAGE_RUN_STATUSES = ['running', 'ok', 'partial', 'failed'] as const;
export type ProductImageRunStatus = (typeof PRODUCT_IMAGE_RUN_STATUSES)[number];

export interface ProductImageRunDto {
  id: string;
  status: ProductImageRunStatus;
  startedAt: string;
  finishedAt?: string;
  startedBy?: string;
  folder?: { name: string; url: string };
  total: number;
  done: number;
  counts: Record<ProductImageStatus, number>;
  results: ProductImageResultDto[];
  error?: string;
}
export interface LatestProductImageRunResponse {
  run: ProductImageRunDto | null;
}
