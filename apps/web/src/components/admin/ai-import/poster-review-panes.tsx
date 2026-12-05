import { patchDraftItem, type DesktopDraft, type DesktopDraftItem } from '@under30ss/shared';
import styles from '../admin.module.css';
import editorStyles from '../admin-editor.module.css';
import formStyles from '../admin-form.module.css';
import { AdminPanel } from '../admin-panel';
import { FormError } from '../field-error';
import { scopeErrors, type FieldErrors } from '../validation-messages';
import {
  PANEL_ITEMS,
  PANEL_MODEL_CROP,
  PANEL_SOURCE,
  REVIEW_CROP_WARNING,
  REVIEW_REASONS_TITLE,
  SOURCE_CLEANED,
  SOURCE_GONE,
} from './ai-import-copy';
import { PosterCropFields } from './poster-crop-fields';
import type { PosterSource } from './poster-crop-preview';
import { PosterItemEditor } from './poster-item-editor';
import { PosterItemList } from './poster-item-list';
import { PosterMetadataFields } from './poster-metadata-fields';
import { groupError, invalidItemIds } from './poster-review-errors';
import { PosterSourceOverlay } from './poster-source-overlay';

interface DraftPaneProps {
  draft: DesktopDraft;
  errors: FieldErrors;
  /** Inputs are off while the draft is locked or being created. */
  disabled: boolean;
  onChange: (draft: DesktopDraft) => void;
}

export function PosterInfoPane({ draft, errors, disabled, onChange }: DraftPaneProps) {
  return (
    <fieldset disabled={disabled} className={formStyles.plainGroup}>
      <div className={editorStyles.pane}>
        {draft.reviewReasons.length > 0 ? (
          <AdminPanel id="poster-reasons" title={REVIEW_REASONS_TITLE}>
            <ul>
              {draft.reviewReasons.map((reason, index) => (
                <li key={index}>{reason}</li>
              ))}
            </ul>
          </AdminPanel>
        ) : null}
        <PosterMetadataFields draft={draft} errors={errors} onChange={onChange} />
        <AdminPanel id="poster-model-crop" title={PANEL_MODEL_CROP}>
          <PosterCropFields
            id="poster-model-crop"
            label={PANEL_MODEL_CROP}
            hideLegend
            value={draft.modelCrop}
            error={groupError(errors, 'modelCrop')}
            onChange={(modelCrop) => onChange({ ...draft, modelCrop })}
          />
          <FormError tone="warning" message={REVIEW_CROP_WARNING} />
        </AdminPanel>
      </div>
    </fieldset>
  );
}

interface ItemsPaneProps extends DraftPaneProps {
  selected: DesktopDraftItem | undefined;
  source: PosterSource | null;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRemove: () => void;
}

export function PosterItemsPane({ draft, errors, disabled, selected, source, onChange, onSelect, onAdd, onRemove }: ItemsPaneProps) {
  return (
    <div className={editorStyles.pane}>
      <AdminPanel id="poster-items" title={PANEL_ITEMS(draft.items.length)}>
        <PosterItemList
          items={draft.items}
          selectedId={selected?.id ?? null}
          invalidIds={invalidItemIds(errors)}
          disabled={disabled}
          onSelect={onSelect}
          onAdd={onAdd}
        />
      </AdminPanel>
      {selected ? (
        <fieldset disabled={disabled} className={formStyles.plainGroup}>
          <PosterItemEditor
            key={selected.id}
            item={selected}
            errors={scopeErrors(errors, `items.${selected.id}.`)}
            source={source}
            modelCrop={draft.modelCrop}
            onChange={(patch) => onChange({ ...draft, items: patchDraftItem(draft.items, selected.id, patch) })}
            onRemove={onRemove}
          />
        </fieldset>
      ) : null}
    </div>
  );
}

interface PreviewPaneProps {
  draft: DesktopDraft;
  source: PosterSource | null;
  selectedId: string | null;
  editable: boolean;
  /** The create finished: the poster image is cleaned up on purpose, not lost. */
  done: boolean;
  onChange: (draft: DesktopDraft) => void;
}

export function PosterPreviewPane({ draft, source, selectedId, editable, done, onChange }: PreviewPaneProps) {
  return (
    <AdminPanel id="poster-source" title={PANEL_SOURCE}>
      {source ? (
        <PosterSourceOverlay
          source={source}
          draft={draft}
          selectedId={selectedId}
          editable={editable}
          onAnchor={(id, sourceAnchor) => onChange({ ...draft, items: patchDraftItem(draft.items, id, { sourceAnchor }) })}
        />
      ) : (
        <p className={styles.hint}>{done ? SOURCE_CLEANED : SOURCE_GONE}</p>
      )}
    </AdminPanel>
  );
}
