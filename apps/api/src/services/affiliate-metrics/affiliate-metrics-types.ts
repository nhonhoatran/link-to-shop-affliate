export type SheetCell = string | number | boolean;

export interface SheetSnapshot {
  sheetId: number;
  title: string;
  /** Displayed values, with link/image formulas preserved, starting at A1. */
  values: SheetCell[][];
  /** Formula grid used only for write-conflict checks. */
  formulas?: string[][];
  /** FORMULA-rendered cells: numbers keep their numeric type and formulas remain text. */
  rawValues?: SheetCell[][];
}

export interface SheetCellWrite {
  row: number;
  column: number;
  value: number;
}

export interface AffiliateSheetClient {
  readFirstSheet(): Promise<SheetSnapshot>;
  /** Writes RAW numbers to the specified tab. The refresh service verifies the saved cells. */
  writeValues(data: Array<{ range: string; values: Array<Array<string | number>> }>): Promise<void>;
}

export interface SkuMetrics {
  id: string;
  attributes: string[];
  stock: number | null;
  price: number | null;
}

export interface ProductMetrics {
  productId: string;
  sourceUrl: string;
  title: string;
  price: number | null;
  priceMax: number | null;
  sold: number | null;
  stock: number | null;
  skus: SkuMetrics[];
  warnings: string[];
}

export interface AffiliateRefreshRow {
  row: number;
  code: string;
  url: string;
  status: 'ready' | 'partial' | 'error' | 'conflict' | 'unchanged' | 'updated';
  metrics?: ProductMetrics;
  ai?: { provider: string; model: string; verified: boolean; title?: string; notes?: string; error?: string };
  messages: string[];
  writes: SheetCellWrite[];
}

export interface AffiliateRefreshReport {
  spreadsheetId: string;
  sheet: string;
  startedAt: string;
  completedAt: string;
  applied: boolean;
  writtenCells: number;
  rows: AffiliateRefreshRow[];
}
