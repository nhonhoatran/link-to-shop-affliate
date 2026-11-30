import { parseOutfitNumber } from '@under30ss/shared';
import type { AdminOutfitDto, Anchor, ImageWithUrl, OutfitInput, OutfitStatus } from '@under30ss/shared';
import { emptyItemFields, itemFromStored, itemToInput, type EditorItem, type ItemPatch, type Side } from './editor-item';

export type { EditorItem, ItemPatch, Side };

export interface EditorState {
  id: string;
  slug: string;
  /** Outfit number as typed ('' = none). */
  number: string;
  /** Number as loaded or last saved; clearing it sends `number: null`. */
  initialNumber: string;
  title: string;
  seoDescription: string;
  modelImage: ImageWithUrl;
  status: OutfitStatus;
  featured: boolean;
  showArrows: boolean;
  collectionIds: string[];
  /** Memberships as loaded or last saved; sent on save only when they differ. */
  initialCollectionIds: string[];
  items: EditorItem[];
  selectedId: string | null;
  /** Snapshot of the last saved content (see snapshotOf), compared to detect unsaved changes. */
  saved: string;
}

export type EditorAction =
  | { type: 'field'; field: 'title' | 'slug' | 'seoDescription' | 'number'; value: string }
  | { type: 'modelImage'; image: ImageWithUrl }
  | { type: 'addItem'; id: string; image: ImageWithUrl }
  | { type: 'updateItem'; id: string; patch: ItemPatch }
  | { type: 'setAnchor'; id: string; anchor: Anchor }
  | { type: 'removeItem'; id: string }
  | { type: 'moveItem'; id: string; side: Side; index: number }
  | { type: 'select'; id: string | null }
  | { type: 'collections'; ids: string[] }
  | { type: 'featured'; value: boolean }
  | { type: 'showArrows'; value: boolean }
  | { type: 'saved'; status: OutfitStatus; snapshot: string };

/** PUT body: `number: null` clears the stored number, an absent `number` keeps it. */
export type OutfitDraftInput = Omit<OutfitInput, 'number'> & { number?: number | null };

export const newItemId = (): string =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const imageRef = ({ key, width, height }: ImageWithUrl) => ({ key, width, height });

export const itemsOnSide = (items: readonly EditorItem[], side: Side): EditorItem[] =>
  items.filter((item) => item.side === side).sort((a, b) => a.order - b.order);

const sameIds = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((id) => b.includes(id));

/** Typed number as the shared schema will judge it: digits only (no "1e3" or "0x10"); anything else maps to -1 (rejected). */
const numberFromText = (text: string): number => parseOutfitNumber(text.trim()) ?? -1;

const numberInput = (state: EditorState): Pick<OutfitDraftInput, 'number'> => {
  if (state.number.trim()) return { number: numberFromText(state.number) };
  return state.initialNumber ? { number: null } : {};
};

/**
 * `featured` is always false here: the API ignores it on update (only the /featured endpoint changes it),
 * and the shared input schema still requires the field.
 * `collectionIds` is sent only when changed here: absent means "keep", so a stale editor cannot overwrite
 * memberships edited from a collection page in the meantime.
 */
export const toOutfitInput = (state: EditorState, status: OutfitStatus = state.status): OutfitDraftInput => ({
  slug: state.slug,
  ...numberInput(state),
  title: state.title,
  ...(state.seoDescription ? { seoDescription: state.seoDescription } : {}),
  modelImage: imageRef(state.modelImage),
  status,
  featured: false,
  showArrows: state.showArrows,
  ...(sameIds(state.collectionIds, state.initialCollectionIds) ? {} : { collectionIds: state.collectionIds }),
  items: state.items.map(itemToInput),
});

/** Featured is saved through its own endpoint, so it is not part of the snapshot and never makes the editor dirty. */
export const snapshotOf = (state: EditorState, status: OutfitStatus = state.status): string => {
  // Memberships are always part of the snapshot (sorted, last) even when toOutfitInput leaves them out.
  // A cleared number (null) and no number are the same saved content.
  const { collectionIds: _sent, number, ...input } = toOutfitInput(state, status);
  return JSON.stringify({ ...input, ...(typeof number === 'number' ? { number } : {}), collectionIds: [...state.collectionIds].sort() });
};

/** Memberships and number that were part of a saved snapshot, so edits made while the request was in flight stay unsaved. */
const savedPartsOfSnapshot = (snapshot: string): { collectionIds: string[]; number: string } => {
  const parsed = JSON.parse(snapshot) as { collectionIds: string[]; number?: number };
  return { collectionIds: parsed.collectionIds, number: typeof parsed.number === 'number' ? String(parsed.number) : '' };
};

export const isDirty = (state: EditorState): boolean => snapshotOf(state) !== state.saved;

export const fromAdminOutfit = (dto: AdminOutfitDto): EditorState => {
  const loadedNumber = dto.number === undefined ? '' : String(dto.number);
  const state: EditorState = {
    id: dto.id,
    slug: dto.slug,
    number: loadedNumber,
    initialNumber: loadedNumber,
    title: dto.title,
    seoDescription: dto.seoDescription ?? '',
    modelImage: dto.modelImage,
    status: dto.status,
    featured: dto.featured,
    showArrows: dto.showArrows ?? false,
    collectionIds: dto.collectionIds ?? [],
    initialCollectionIds: dto.collectionIds ?? [],
    items: dto.items.map(itemFromStored),
    selectedId: null,
    saved: '',
  };
  return { ...state, saved: snapshotOf(state) };
};

const renumber = (items: EditorItem[]): EditorItem[] => {
  const orderOf = new Map<string, number>();
  for (const side of ['left', 'right'] as const) {
    itemsOnSide(items, side).forEach((item, index) => orderOf.set(item.id, index));
  }
  return items.map((item) => ({ ...item, order: orderOf.get(item.id) ?? item.order }));
};

const mapItem = (items: EditorItem[], id: string, change: (item: EditorItem) => EditorItem): EditorItem[] =>
  items.map((item) => (item.id === id ? change(item) : item));

const moveItem = (items: EditorItem[], id: string, side: Side, index: number): EditorItem[] => {
  const moving = items.find((item) => item.id === id);
  if (!moving) return items;
  const target = itemsOnSide(items, side).filter((item) => item.id !== id);
  target.splice(Math.max(0, Math.min(index, target.length)), 0, { ...moving, side });
  const placed = target.map((item, position) => ({ ...item, order: position }));
  const placedIds = new Set(placed.map((item) => item.id));
  return renumber([...items.filter((item) => !placedIds.has(item.id)), ...placed]);
};

export const editorReducer = (state: EditorState, action: EditorAction): EditorState => {
  switch (action.type) {
    case 'field':
      return { ...state, [action.field]: action.value };
    case 'modelImage':
      return { ...state, modelImage: action.image };
    case 'addItem': {
      const side: Side = itemsOnSide(state.items, 'left').length <= itemsOnSide(state.items, 'right').length ? 'left' : 'right';
      const item: EditorItem = {
        id: action.id,
        name: `Món ${state.items.length + 1}`,
        subtitle: '',
        description: '',
        image: action.image,
        side,
        order: itemsOnSide(state.items, side).length,
        anchor: undefined,
        affiliateUrl: '',
        ...emptyItemFields,
      };
      return { ...state, items: [...state.items, item], selectedId: item.id };
    }
    case 'updateItem':
      return { ...state, items: mapItem(state.items, action.id, (item) => ({ ...item, ...action.patch })) };
    case 'setAnchor':
      return { ...state, items: mapItem(state.items, action.id, (item) => ({ ...item, anchor: action.anchor })) };
    case 'removeItem':
      return {
        ...state,
        items: renumber(state.items.filter((item) => item.id !== action.id)),
        selectedId: state.selectedId === action.id ? null : state.selectedId,
      };
    case 'moveItem':
      return { ...state, items: moveItem(state.items, action.id, action.side, action.index) };
    case 'select':
      return { ...state, selectedId: action.id };
    case 'collections':
      return { ...state, collectionIds: action.ids };
    case 'featured':
      return { ...state, featured: action.value };
    case 'showArrows':
      return { ...state, showArrows: action.value };
    case 'saved': {
      const savedParts = savedPartsOfSnapshot(action.snapshot);
      return {
        ...state,
        status: action.status,
        saved: action.snapshot,
        initialCollectionIds: savedParts.collectionIds,
        initialNumber: savedParts.number,
      };
    }
  }
};
