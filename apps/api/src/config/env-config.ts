import { outfitStatusSchema } from '@under30ss/shared';
import { z } from 'zod';

const booleanString = z.enum(['true', 'false']).transform((value) => value === 'true');
const positiveInt = z.coerce.number().int().positive();

const isTimeZone = (value: string): boolean => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

const emptyToUndefined = (value: unknown): unknown => (typeof value === 'string' && value.trim() === '' ? undefined : value);
// Compose passes unset optional variables as empty strings.
const optionalText = z.preprocess(emptyToUndefined, z.string().optional());
const pemKey = z.preprocess(
  (value) => (typeof value === 'string' ? emptyToUndefined(value.trim().replace(/^"|"$/g, '').replace(/\\n/g, '\n').trim()) : value),
  z.string().includes('-----BEGIN', { error: 'must be a PEM private key' }).optional(),
);

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: positiveInt.default(4000),

  MONGODB_URI: z.string().min(1),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  SESSION_MAX_AGE_HOURS: positiveInt.default(168),
  // Unset: secure cookies in production only. Plain-HTTP deployments must set "false" explicitly.
  SESSION_COOKIE_SECURE: booleanString.optional(),

  S3_ENDPOINT: z.string().url(),
  S3_REGION: z.string().min(1).default('us-east-1'),
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY: z.string().min(1),
  S3_SECRET_KEY: z.string().min(1),
  S3_FORCE_PATH_STYLE: booleanString.default(true),
  MEDIA_PUBLIC_BASE_URL: z.string().min(1),

  WEB_REVALIDATE_URL: z.string().url(),
  REVALIDATE_SECRET: z.string().min(16, 'REVALIDATE_SECRET must be at least 16 characters'),

  UPLOAD_MAX_MB: positiveInt.default(10),
  // Hard cap for the admin-configurable upload limit; the Caddy body limit uses the same value.
  UPLOAD_MAX_MB_CEILING: positiveInt.default(20),
  WEBP_QUALITY: z.coerce.number().int().min(1).max(100).default(82),
  IMAGE_MAX_EDGE_MODEL: positiveInt.default(1600),
  IMAGE_MAX_EDGE_ITEM: positiveInt.default(800),

  ADMIN_PAGE_SIZE_DEFAULT: positiveInt.default(20),
  ADMIN_PAGE_SIZE_MAX: positiveInt.default(100),

  PUBLIC_LOOKS_PAGE_SIZE: positiveInt.default(12),
  PUBLIC_RELATED_OUTFITS_COUNT: positiveInt.default(8),
  PUBLIC_PAGE_SIZE_MAX: positiveInt.default(48),

  IMPORT_TOKEN_MAX_AGE_DAYS: positiveInt.default(365),
  IMPORT_ACTIVE_TOKENS_PER_ADMIN: positiveInt.default(20),
  IMPORT_SESSIONS_PER_TOKEN: positiveInt.default(100),
  IMPORT_SESSION_MAX_MEDIA: positiveInt.default(1000),
  IMPORT_SESSION_MAX_OPERATIONS: positiveInt.default(100),
  IMPORT_LEASE_MS: positiveInt.default(120_000),
  IMPORT_RATE_LIMIT_WINDOW_MS: positiveInt.default(60_000),
  IMPORT_RATE_LIMIT_MAX: positiveInt.default(120),

  // SOP step 6: review the metrics of a post from day AFTER; it is overdue after day OVERDUE.
  OPS_METRICS_REVIEW_AFTER_DAYS: positiveInt.default(3),
  OPS_METRICS_REVIEW_OVERDUE_DAYS: positiveInt.default(5),
  // "Today" for post dates and the review window; same variable name as the web app.
  ADMIN_TIME_ZONE: z.string().min(1).refine(isTimeZone, 'must be an IANA time zone').default('Asia/Ho_Chi_Minh'),
  // Downloading a shop picture from a link (catalogue import, "use shop image").
  SHEET_NEW_OUTFIT_STATUS: outfitStatusSchema.default('published'),
  REMOTE_IMAGE_FETCH_TIMEOUT_MS: positiveInt.default(10_000),

  // Both unset = AI features off. The token is a secret: never log it or put it in an error.
  AI_WORKER_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  AI_WORKER_TOKEN: optionalText,
  // Safety ceiling for the request body; keep equal to the worker's own limit of the same name.
  AI_WORKER_MAX_REQUEST_MB: positiveInt.default(40),

  // Dedicated affiliate metrics CLI credentials. Website Sheet imports keep their settings-based API key.
  GOOGLE_SHEETS_SPREADSHEET_ID: optionalText,
  GOOGLE_SERVICE_ACCOUNT_EMAIL: optionalText,
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: pemKey,
  GOOGLE_SERVICE_ACCOUNT_JSON_PATH: optionalText,
  AFFILIATE_AI_PROVIDER: z.enum(['openrouter', 'deepseek']).default('openrouter'),
  AFFILIATE_AI_BASE_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  AFFILIATE_AI_API_KEY: optionalText,
  AFFILIATE_AI_MODEL: z.preprocess(emptyToUndefined, z.string().min(1).optional()),

  ALLOWED_ORIGIN: z.string().min(1),
});

export type Env = Omit<z.infer<typeof envSchema>, 'SESSION_COOKIE_SECURE'> & { SESSION_COOKIE_SECURE: boolean };

export class EnvConfigError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Invalid environment configuration:\n${issues.map((line) => `  - ${line}`).join('\n')}`);
    this.name = 'EnvConfigError';
  }
}

export const parseEnv = (source: NodeJS.ProcessEnv = process.env): Env => {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new EnvConfigError(result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`));
  }
  if (result.data.ADMIN_PAGE_SIZE_DEFAULT > result.data.ADMIN_PAGE_SIZE_MAX) {
    throw new EnvConfigError(['ADMIN_PAGE_SIZE_DEFAULT: must not exceed ADMIN_PAGE_SIZE_MAX']);
  }
  for (const name of ['PUBLIC_LOOKS_PAGE_SIZE', 'PUBLIC_RELATED_OUTFITS_COUNT'] as const) {
    if (result.data[name] > result.data.PUBLIC_PAGE_SIZE_MAX) {
      throw new EnvConfigError([`${name}: must not exceed PUBLIC_PAGE_SIZE_MAX`]);
    }
  }
  if (result.data.UPLOAD_MAX_MB > result.data.UPLOAD_MAX_MB_CEILING) {
    throw new EnvConfigError(['UPLOAD_MAX_MB: must not exceed UPLOAD_MAX_MB_CEILING']);
  }
  if (result.data.OPS_METRICS_REVIEW_OVERDUE_DAYS < result.data.OPS_METRICS_REVIEW_AFTER_DAYS) {
    throw new EnvConfigError(['OPS_METRICS_REVIEW_OVERDUE_DAYS: must not be lower than OPS_METRICS_REVIEW_AFTER_DAYS']);
  }
  return { ...result.data, SESSION_COOKIE_SECURE: result.data.SESSION_COOKIE_SECURE ?? result.data.NODE_ENV === 'production' };
};

let cached: Env | undefined;

export const getEnv = (): Env => {
  cached ??= parseEnv();
  return cached;
};

export const resetEnvCache = (): void => {
  cached = undefined;
};
