import { sheetTabHref, type AdminAlertDto, type SheetLinksDto, type SyncTab } from '@under30ss/shared';
import { CollectionModel } from '../../models/collection-model';
import { OutfitModel } from '../../models/outfit-model';
import type { OpsAlertRecord } from '../../models/ops-alert-model';
import { ProductModel } from '../../models/product-model';
import { isObjectId } from '../../lib/object-id';
import { collectionKeyOf } from '../sheet-sync/sheet-collection-rows';
import { sheetKeyOf } from '../sheet-sync/sheet-outfit-write';

/** Admin edit pages (`ADMIN_PATHS.{product,outfit,collection}Edit` in the web app); each takes the record `_id`. */
const ADMIN_PAGE = { product: '/admin/products', outfit: '/admin/outfits', collection: '/admin/collections' } as const;

type Model = keyof typeof ADMIN_PAGE;
type Target = { model: Model; by: 'code' | 'id' | 'number'; value: string };

const OUTFIT_TABS: readonly SyncTab[] = ['outfit', 'outfitProduct'];
const COLLECTION_TABS: readonly SyncTab[] = ['collection', 'collectionOutfit'];

/** Which admin record an alert is about, read from its subject (product code, outfit/collection id, or a Sheet row key). */
const targetOf = ({ subject }: Pick<OpsAlertRecord, 'subject'>): Target | null => {
  const { kind, key, tab } = subject;
  if (!key) return null;
  if (kind === 'product') return { model: 'product', by: 'code', value: key };
  if (kind === 'outfit' || kind === 'collection') return isObjectId(key) ? { model: kind, by: 'id', value: key } : null;
  if (kind !== 'sheet-row' || !tab) return null;
  if (tab === 'product') return { model: 'product', by: 'code', value: key };
  // Outfit rows are keyed `#14`, outfit item rows `#14/AO01`; collection rows `C01`, membership rows `C01/#14`.
  const number = /^#(\d+)(?:\/|$)/.exec(key)?.[1];
  if ((OUTFIT_TABS as readonly string[]).includes(tab)) return number ? { model: 'outfit', by: 'number', value: number } : null;
  if ((COLLECTION_TABS as readonly string[]).includes(tab)) return { model: 'collection', by: 'code', value: key.split('/')[0] ?? '' };
  return null;
};

const valuesOf = (targets: Target[], by: Target['by']): string[] => [...new Set(targets.filter((target) => target.by === by).map((target) => target.value))];

type Found = { _id: unknown; code?: string; number?: number; sheetSource?: { key?: string } };

/** Maps `${by}:${value}` to the record id, one query per record type; ids are checked too so a deleted record gets no link. */
const lookup = async (model: Model, targets: Target[]): Promise<Map<string, string>> => {
  const found = new Map<string, string>();
  const ids = valuesOf(targets, 'id');
  if (model === 'product') {
    for (const doc of await ProductModel.find({ code: { $in: valuesOf(targets, 'code') } }, { code: 1 }).lean<Found[]>()) found.set(`code:${doc.code}`, String(doc._id));
    return found;
  }
  if (model === 'outfit') {
    const numbers = valuesOf(targets, 'number').map(Number);
    const sheetKeys = new Map(numbers.map((number) => [sheetKeyOf(number), number]));
    const docs = await OutfitModel.find(
      { $or: [{ _id: { $in: ids } }, { 'sheetSource.key': { $in: [...sheetKeys.keys()] } }, { number: { $in: numbers } }] },
      { number: 1, sheetSource: 1 },
    ).lean<Found[]>();
    for (const doc of docs) {
      found.set(`id:${String(doc._id)}`, String(doc._id));
      // The Sheet code names the outfit the sync owns, even after its number was changed in the admin.
      const sheetNumber = sheetKeys.get(doc.sheetSource?.key ?? '');
      if (sheetNumber !== undefined) found.set(`number:${sheetNumber}`, String(doc._id));
    }
    for (const doc of docs) if (doc.number !== undefined && !found.has(`number:${doc.number}`)) found.set(`number:${doc.number}`, String(doc._id));
    return found;
  }
  const codes = new Map(valuesOf(targets, 'code').map((code) => [collectionKeyOf(code), code]));
  const docs = await CollectionModel.find({ $or: [{ _id: { $in: ids } }, { 'sheetSource.key': { $in: [...codes.keys()] } }] }, { sheetSource: 1 }).lean<Found[]>();
  for (const doc of docs) {
    found.set(`id:${String(doc._id)}`, String(doc._id));
    const code = codes.get(doc.sheetSource?.key ?? '');
    if (code !== undefined) found.set(`code:${code}`, String(doc._id));
  }
  return found;
};

/** One batched lookup per record type for the whole page, so a list never costs a query per row. */
export const resolveAlertHrefs = async (alerts: OpsAlertRecord[]): Promise<Map<string, string>> => {
  const wanted = new Map<string, Target>();
  for (const alert of alerts) {
    const target = targetOf(alert);
    if (target) wanted.set(String(alert._id), target);
  }
  const byModel = new Map<Model, Target[]>();
  for (const target of wanted.values()) byModel.set(target.model, [...(byModel.get(target.model) ?? []), target]);
  const found = new Map<Model, Map<string, string>>();
  await Promise.all([...byModel].map(async ([model, targets]) => found.set(model, await lookup(model, targets))));

  const hrefs = new Map<string, string>();
  for (const [alertId, target] of wanted) {
    const id = found.get(target.model)?.get(`${target.by}:${target.value}`);
    if (id) hrefs.set(alertId, `${ADMIN_PAGE[target.model]}/${id}`);
  }
  return hrefs;
};

const sheetRowHrefOf = ({ subject }: OpsAlertRecord, links: SheetLinksDto | null): string | undefined =>
  subject.kind === 'sheet-row' && subject.tab ? sheetTabHref(links, subject.tab, subject.row) : undefined;

export const toAdminAlertDto = (alert: OpsAlertRecord, href: string | undefined, sheetLinks: SheetLinksDto | null = null): AdminAlertDto => {
  const sheetRowHref = sheetRowHrefOf(alert, sheetLinks);
  return {
    id: String(alert._id),
    type: alert.type,
    group: alert.group,
    severity: alert.severity,
    scope: alert.scope,
    subject: alert.subject,
    message: alert.message,
    ...(alert.hint ? { hint: alert.hint } : {}),
    ...(alert.details ? { details: alert.details } : {}),
    firstSeenAt: alert.firstSeenAt.toISOString(),
    lastSeenAt: alert.lastSeenAt.toISOString(),
    ...(alert.resolvedAt ? { resolvedAt: alert.resolvedAt.toISOString() } : {}),
    occurrences: alert.occurrences,
    ...(href ? { href } : {}),
    ...(sheetRowHref ? { sheetRowHref } : {}),
  };
};
