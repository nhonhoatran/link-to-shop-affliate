import { createHash } from 'node:crypto';
import { SheetImageFailureModel } from '../../models/sheet-image-failure-model';

export interface ImageFailure {
  lastFailedAt: Date;
  failCount: number;
}

const idOf = (url: string): string => createHash('sha256').update(url).digest('hex');

/** Failures are kept per source URL (not per outfit): one dead product image is shared by every outfit that uses it. */
export const loadFailures = async (urls: readonly string[]): Promise<Map<string, ImageFailure>> => {
  if (urls.length === 0) return new Map();
  const ids = new Map(urls.map((url) => [idOf(url), url]));
  const found = await SheetImageFailureModel.find({ _id: { $in: [...ids.keys()] } }).lean();
  return new Map(found.map((doc) => [ids.get(doc._id)!, { lastFailedAt: doc.lastFailedAt, failCount: doc.failCount }]));
};

export const recordFailure = async (url: string, now: Date): Promise<void> => {
  await SheetImageFailureModel.updateOne({ _id: idOf(url) }, { $set: { lastFailedAt: now }, $inc: { failCount: 1 } }, { upsert: true });
};

export const clearFailure = async (url: string): Promise<void> => {
  await SheetImageFailureModel.deleteOne({ _id: idOf(url) });
};

/** Sources nobody asks for any more (the Sheet changed) must not pile up. */
export const pruneFailures = async (olderThan: Date): Promise<void> => {
  await SheetImageFailureModel.deleteMany({ lastFailedAt: { $lt: olderThan } });
};
