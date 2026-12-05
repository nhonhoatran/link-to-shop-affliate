import { Schema, model } from 'mongoose';
import type { DailyReportRowDto, DailyReportTotalsDto } from '@under30ss/shared';

export interface DailyReportDoc {
  date: string;
  comparedTo?: string;
  generatedAt: Date;
  totals: DailyReportTotalsDto;
  rows: DailyReportRowDto[];
}

const dailyReportSchema = new Schema<DailyReportDoc>(
  {
    date: { type: String, required: true, unique: true },
    comparedTo: String,
    generatedAt: { type: Date, required: true },
    // Written by the daily job in the shared contract shape.
    totals: { type: Schema.Types.Mixed, required: true },
    rows: { type: [{ type: Schema.Types.Mixed }], default: [] },
  },
  { collection: 'daily_reports', timestamps: false },
);

export const DailyReportModel = model<DailyReportDoc>('DailyReport', dailyReportSchema);
