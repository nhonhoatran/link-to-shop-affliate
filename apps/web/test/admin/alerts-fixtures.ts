import type { AdminAlertDto, AlertCountsDto, AutomationStatusDto, DailyReportResponse, SyncRunDto } from '@under30ss/shared';

export const syncRun = (over: Partial<SyncRunDto> = {}): SyncRunDto => ({
  id: 'run1',
  kind: 'sync',
  trigger: 'schedule',
  apply: true,
  status: 'ok',
  startedAt: '2026-12-05T03:30:00.000Z',
  finishedAt: '2026-12-05T03:31:05.000Z',
  tabs: { outfit: { read: 20, create: 2, update: 3, unchanged: 14, skip: 0, error: 1 } },
  issueCount: 1,
  statusValues: [{ tab: 'outfit', value: 'Đã đăng', count: 4, published: true }],
  images: { fetched: 0, pending: 0 },
  ...over,
});

export const automationStatus = (over: Partial<AutomationStatusDto> = {}): AutomationStatusDto => ({
  autoSyncEnabled: true,
  syncIntervalMinutes: 30,
  dailyReportHour: 7,
  dailyReportEnabled: true,
  running: false,
  lastSync: syncRun(),
  lastDaily: null,
  sheetLinks: { editUrl: 'https://docs.google.com/spreadsheets/d/abc/edit', tabs: [{ tab: 'outfit', gid: 11 }] },
  nextSyncAt: '2026-12-05T04:00:00.000Z',
  staleSync: false,
  ...over,
});

export const alertCounts: AlertCountsDto = {
  open: { critical: 1, warning: 2, info: 0 },
  byGroup: { 'sheet-data': 1, 'link-image': 0, 'price-sales': 0, stock: 2 },
};

export const sheetRowAlert = (over: Partial<AdminAlertDto> = {}): AdminAlertDto => ({
  id: 'a1',
  type: 'sheet-row-error',
  group: 'sheet-data',
  severity: 'critical',
  scope: 'sheet:outfit',
  subject: { kind: 'sheet-row', key: '#7', label: '#7', tab: 'outfit', row: 7 },
  message: 'Thiếu ảnh mẫu',
  firstSeenAt: '2026-12-04T03:00:00.000Z',
  lastSeenAt: '2026-12-05T03:30:00.000Z',
  occurrences: 3,
  href: '/admin/outfits/o7',
  sheetRowHref: 'https://docs.google.com/spreadsheets/d/abc/edit#gid=11&range=A7',
  ...over,
});

export const stockAlert = (over: Partial<AdminAlertDto> = {}): AdminAlertDto => ({
  id: 'a2',
  type: 'stock-out',
  group: 'stock',
  severity: 'warning',
  scope: 'daily:stock',
  subject: { kind: 'product', key: 'AO01', label: 'Áo thun trắng' },
  message: 'Hết hàng',
  hint: 'Sản phẩm đang nằm trong outfit đã đăng',
  details: {
    stock: 0,
    outfits: [
      { id: 'o1', number: 14, title: 'Đi biển', status: 'published' },
      { id: 'o2', title: 'Đi làm', status: 'draft' },
      { broken: true },
    ],
  },
  firstSeenAt: '2026-12-05T00:00:00.000Z',
  lastSeenAt: '2026-12-05T00:00:00.000Z',
  occurrences: 1,
  href: '/admin/products/p1',
  ...over,
});

export const dailyReport: DailyReportResponse = {
  prevDate: '2026-12-04',
  nextDate: null,
  total: 2,
  page: 1,
  size: 20,
  report: {
    date: '2026-12-05',
    comparedTo: '2026-12-04',
    generatedAt: '2026-12-05T00:05:00.000Z',
    totals: {
      products: 2,
      soldDelta: 15,
      potentialCommission: 45000,
      priceUp: 1,
      priceDown: 0,
      outOfStock: 1,
      lowStock: 0,
      unverifiedLinks: 2,
      openAlerts: { critical: 1, warning: 2, info: 0 },
    },
    rows: [
      { code: 'AO01', name: 'Áo thun trắng', priceBefore: 200000, priceAfter: 220000, priceChangePercent: 10, soldBefore: 100, soldAfter: 110, soldDelta: 10, stock: 0, stockVirtual: false, commissionUnit: 'vnd', potentialCommission: 45000, publishedOutfitCount: 1 },
      { code: 'QU02', name: 'Quần jean', priceAfter: 300000, soldBefore: 5, soldAfter: 10, soldDelta: 5, stock: 999, stockVirtual: true, publishedOutfitCount: 0 },
    ],
  },
};
