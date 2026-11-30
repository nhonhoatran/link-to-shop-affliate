import { outfitOpsUrl, type OutfitOpsDto } from '@under30ss/shared';
import { adminGet } from './admin-api';

/** Saved operations record (progress and content bundle) of one outfit; 404 when the outfit does not exist. */
export const getOutfitOps = (id: string) => adminGet<OutfitOpsDto>(outfitOpsUrl.ops(id));
