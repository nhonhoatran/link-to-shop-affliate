import { buildOutfitSearchText, type Outfit, type OutfitItem } from '@under30ss/shared';
import { conflict } from '../../lib/app-error';
import { OutfitModel, type OutfitRecord } from '../../models/outfit-model';
import { assertPublicImageKeys } from '../outfit-service';
import { toOutfit } from '../outfit-mapper';

export const OUTFIT_CHANGED_MESSAGE = 'Outfit vừa được sửa ở nơi khác, hãy xem trước lại';

/**
 * Writes only `items`, and only while the outfit is still at the version that was read (`updatedAt`):
 * a status, title, slug or item edit made meanwhile is never overwritten (409 instead).
 */
export const writeOutfitItemsIfUnchanged = async (outfit: Outfit, items: OutfitItem[]): Promise<Outfit> => {
  assertPublicImageKeys(outfit.modelImage, items);
  const updated = await OutfitModel.findOneAndUpdate(
    { _id: outfit.id, updatedAt: new Date(outfit.updatedAt) },
    { $set: { items, searchText: buildOutfitSearchText({ ...outfit, items }) } },
    { returnDocument: 'after', runValidators: true },
  ).lean<OutfitRecord>();
  if (!updated) throw conflict(OUTFIT_CHANGED_MESSAGE);
  return toOutfit(updated);
};
