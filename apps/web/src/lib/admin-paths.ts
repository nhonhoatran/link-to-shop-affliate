export const LOGIN_PATH = '/admin/login';

export const ADMIN_PATHS = {
  overview: '/admin',
  outfits: '/admin/outfits',
  outfitNew: '/admin/outfits/new',
  outfitEdit: (id: string) => `/admin/outfits/${id}`,
  /** Operations progress, content bundle, hand-over note and image prompts of one outfit. */
  outfitOps: (id: string) => `/admin/outfits/${id}/ops`,
  /** 1080 × 1920 PNG export of the saved outfit. */
  outfitPoster: (id: string) => `/admin/outfits/${id}/poster`,
  products: '/admin/products',
  productNew: '/admin/products/new',
  productEdit: (id: string) => `/admin/products/${id}`,
  /** Paste or upload the "0. product" and "2. outfit_product" tabs of the operations sheet. */
  productImport: '/admin/products/import',
  collections: '/admin/collections',
  collectionNew: '/admin/collections/new',
  collectionEdit: (id: string) => `/admin/collections/${id}`,
  newsletter: '/admin/newsletter',
  /** History of AI runs with cancel and retry. */
  aiJobs: '/admin/ai-jobs',
  /** Upload posters, follow the AI analysis and create website drafts from them. */
  aiImport: '/admin/ai-import',
  aiImportReview: (jobId: string) => `/admin/ai-import/${encodeURIComponent(jobId)}`,
  home: '/admin/home',
  homePreview: '/admin/home-preview',
  settings: '/admin/settings',
  users: '/admin/users',
  importTokens: '/admin/import-tokens',
  /** Sheet automation status, open alerts, daily report and sync run history. */
  alerts: '/admin/alerts',
  alertRun: (id: string) => `/admin/alerts/runs/${encodeURIComponent(id)}`,
  login: LOGIN_PATH,
} as const;
