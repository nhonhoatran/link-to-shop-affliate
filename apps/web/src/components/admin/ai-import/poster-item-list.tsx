import type { DesktopDraftItem } from '@under30ss/shared';
import { MAX_ITEMS_PER_OUTFIT } from '@under30ss/shared';
import styles from '../admin.module.css';
import editorStyles from '../admin-editor.module.css';
import { StatusTag } from '../field-error';
import { ITEM_ADD_LABEL, ITEM_HAS_ERROR, ITEM_NONE, ITEM_PICKER_LABEL, itemRowLabel } from './ai-import-copy';

interface PosterItemListProps {
  items: DesktopDraftItem[];
  selectedId: string | null;
  /** Ids of the items that have a save or create error. */
  invalidIds: ReadonlySet<string>;
  disabled: boolean;
  onSelect: (id: string) => void;
  onAdd: () => void;
}

/** Left column first, then right, each by its order: how the items sit on the poster. */
export function PosterItemList({ items, selectedId, invalidIds, disabled, onSelect, onAdd }: PosterItemListProps) {
  const sorted = [...items].sort((a, b) => a.side.localeCompare(b.side) || a.order - b.order);
  return (
    <>
      {sorted.length === 0 ? (
        <p className={styles.hint}>{ITEM_NONE}</p>
      ) : (
        <ul className={editorStyles.itemList} aria-label={ITEM_PICKER_LABEL}>
          {sorted.map((item) => {
            const selected = item.id === selectedId;
            const invalid = invalidIds.has(item.id);
            return (
              <li
                key={item.id}
                className={`${editorStyles.itemRow} ${selected ? editorStyles.itemRowSelected : ''} ${invalid ? editorStyles.itemRowInvalid : ''}`}
              >
                <button type="button" className={editorStyles.itemSelect} aria-pressed={selected} onClick={() => onSelect(item.id)}>
                  <span>{itemRowLabel(item.side, item.order, item.name)}</span>
                  {invalid ? <StatusTag tone="error">{ITEM_HAS_ERROR}</StatusTag> : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className={styles.btnGroup}>
        <button
          type="button"
          className={`${styles.btn} ${styles.btnSecondary}`}
          disabled={disabled || items.length >= MAX_ITEMS_PER_OUTFIT}
          onClick={onAdd}
        >
          {ITEM_ADD_LABEL}
        </button>
      </div>
    </>
  );
}
