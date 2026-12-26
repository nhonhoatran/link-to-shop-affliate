export const LOGIN_PATH = '/admin/login';

export const ADMIN_PATHS = {
  overview: '/admin',
  outfits: '/admin/outfits',
  outfitEdit: (id: string) => `/admin/outfits/${id}`,
  /** Operations progress, content bundle, hand-over note and image prompts of one outfit. */
  outfitOps: (id: string) => `/admin/outfits/${id}/ops`,
  /** 1080 × 1920 PNG export of the saved outfit. */
  outfitPoster: (id: string) => `/admin/outfits/${id}/poster`,
  products: '/admin/products',
  productEdit: (id: string) => `/admin/products/${id}`,
  collections: '/admin/collections',
  collectionNew: '/admin/collections/new',
  collectionEdit: (id: string) => `/admin/collections/${id}`,
  newsletter: '/admin/newsletter',
  home: '/admin/home',
  homePreview: '/admin/home-preview',
  settings: '/admin/settings',
  users: '/admin/users',
  importTokens: '/admin/import-tokens',
  login: LOGIN_PATH,
} as const;

export const DRIVE_PANEL_HASH = '#settings-drive-title';
/** The Google Drive connection panel of the settings page. */
export const DRIVE_SETTINGS_HREF = `${ADMIN_PATHS.settings}?tab=google${DRIVE_PANEL_HASH}`;
