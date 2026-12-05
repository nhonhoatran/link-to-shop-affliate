'use client';

import { useState } from 'react';
import type { DesktopDraftItem, PercentRect } from '@under30ss/shared';
import styles from '../admin.module.css';
import formStyles from '../admin-form.module.css';
import { AdminFormField } from '../admin-form-field';
import { AdminPanel } from '../admin-panel';
import { ConfirmDialog } from '../confirm-dialog';
import type { FieldErrors } from '../validation-messages';
import {
  FIELD,
  ITEM_CROP_LABEL,
  ITEM_CROP_PREVIEW,
  ITEM_REASONS_TITLE,
  ITEM_REMOVE_LABEL,
  ITEM_SIDE_LEFT,
  ITEM_SIDE_RIGHT,
  LINK_HINT,
  PANEL_ITEM_DETAIL,
  itemRemoveMessage,
  itemRemoveTitle,
} from './ai-import-copy';
import { PosterAnchorFields } from './poster-anchor-fields';
import { PosterCropFields } from './poster-crop-fields';
import { PosterCropPreview, type PosterSource } from './poster-crop-preview';
import { groupError } from './poster-review-errors';

interface PosterItemEditorProps {
  item: DesktopDraftItem;
  /** Errors for this item only, keyed by field name (name, crop, sourceAnchor, ...). */
  errors: FieldErrors;
  /** Null once the poster image was cleaned up: the crop preview is then left out. */
  source: PosterSource | null;
  modelCrop: PercentRect | null;
  onChange: (patch: Partial<DesktopDraftItem>) => void;
  onRemove: () => void;
}

export function PosterItemEditor({ item, errors, source, modelCrop, onChange, onRemove }: PosterItemEditorProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  return (
    <AdminPanel id="poster-item" title={PANEL_ITEM_DETAIL}>
      {source ? <PosterCropPreview source={source} crop={item.crop} label={ITEM_CROP_PREVIEW} /> : null}
      <AdminFormField id="poster-item-name" label={FIELD.itemName} error={errors.name}>
        {(control) => <input {...control} value={item.name} maxLength={80} onChange={(e) => onChange({ name: e.target.value })} />}
      </AdminFormField>
      <AdminFormField id="poster-item-subtitle" label={FIELD.itemSubtitle} error={errors.subtitle}>
        {(control) => <input {...control} value={item.subtitle} maxLength={80} onChange={(e) => onChange({ subtitle: e.target.value })} />}
      </AdminFormField>
      <AdminFormField id="poster-item-description" label={FIELD.itemDescription} error={errors.description}>
        {(control) => <textarea {...control} rows={3} value={item.description} maxLength={240} onChange={(e) => onChange({ description: e.target.value })} />}
      </AdminFormField>
      <AdminFormField id="poster-item-link" label={FIELD.itemLink} hint={LINK_HINT} error={errors.affiliateUrl}>
        {(control) => (
          <input {...control} type="url" inputMode="url" value={item.affiliateUrl} onChange={(e) => onChange({ affiliateUrl: e.target.value.trim() })} />
        )}
      </AdminFormField>
      <AdminFormField id="poster-item-side" label={FIELD.itemSide} error={errors.side}>
        {(control) => (
          <select {...control} value={item.side} onChange={(e) => onChange({ side: e.target.value === 'right' ? 'right' : 'left' })}>
            <option value="left">{ITEM_SIDE_LEFT}</option>
            <option value="right">{ITEM_SIDE_RIGHT}</option>
          </select>
        )}
      </AdminFormField>
      <AdminFormField id="poster-item-order" label={FIELD.itemOrder} error={errors.order}>
        {(control) => (
          <input
            {...control}
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            value={item.order + 1}
            onChange={(e) => onChange({ order: Math.max(0, Math.trunc(Number(e.target.value)) - 1) })}
          />
        )}
      </AdminFormField>
      <PosterCropFields id="poster-item-crop" label={ITEM_CROP_LABEL} value={item.crop} error={groupError(errors, 'crop')} onChange={(crop) => onChange({ crop })} />
      <PosterAnchorFields id="poster-item-anchor" value={item.sourceAnchor} modelCrop={modelCrop} error={groupError(errors, 'sourceAnchor')} onChange={(sourceAnchor) => onChange({ sourceAnchor })} />
      {item.reviewReasons.length > 0 ? (
        <div className={`${formStyles.formError} ${formStyles.formWarning}`}>
          <strong>{ITEM_REASONS_TITLE}</strong>
          <ul>
            {item.reviewReasons.map((reason, index) => (
              <li key={index}>{reason}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className={formStyles.formActions}>
        <button type="button" className={`${styles.btn} ${styles.btnDanger}`} onClick={() => setConfirmOpen(true)}>
          {ITEM_REMOVE_LABEL}
        </button>
      </div>
      <ConfirmDialog
        open={confirmOpen}
        title={itemRemoveTitle}
        message={itemRemoveMessage(item.name)}
        confirmLabel={ITEM_REMOVE_LABEL}
        danger
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          onRemove();
        }}
      />
    </AdminPanel>
  );
}
