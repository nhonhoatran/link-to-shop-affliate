'use client';

import type { Dispatch } from 'react';
import type { EditorAction, EditorState } from '@/hooks/admin/editor-state';
import { AdminFormField } from './admin-form-field';
import { AdminPanel } from './admin-panel';
import { OutfitShortLink } from './outfit-short-link';
import { MediaDropzone } from './media-dropzone';
import { CollectionPicker } from './pickers/collection-picker';
import type { FieldErrors } from './validation-messages';

interface OutfitDetailsFormProps {
  /** Public site origin (SITE_URL) for the short link. */
  siteUrl: string;
  state: EditorState;
  errors: FieldErrors;
  dispatch: Dispatch<EditorAction>;
}

export function OutfitDetailsForm({ siteUrl, state, errors, dispatch }: OutfitDetailsFormProps) {
  const setField = (field: 'title' | 'slug' | 'seoDescription' | 'number') => (value: string) =>
    dispatch({ type: 'field', field, value });

  return (
    <AdminPanel id="editor-details" title="Thông tin outfit">
      <AdminFormField id="outfit-title" label="Tên outfit" error={errors.title}>
        {(control) => (
          <input {...control} value={state.title} maxLength={120} onChange={(e) => setField('title')(e.target.value)} />
        )}
      </AdminFormField>
      <AdminFormField
        id="outfit-slug"
        label="Đường dẫn (slug)"
        hint="Đổi slug sẽ đổi địa chỉ trang"
        error={errors.slug}
      >
        {(control) => (
          <input {...control} value={state.slug} maxLength={80} onChange={(e) => setField('slug')(e.target.value)} />
        )}
      </AdminFormField>
      <AdminFormField
        id="outfit-number"
        label="Mã outfit"
        hint={state.status === 'draft' ? 'Để trống nếu chưa có số. Link chỉ mở được khi outfit đã đăng' : 'Để trống nếu chưa có số'}
        error={errors.number}
      >
        {(control) => (
          <input
            {...control}
            inputMode="numeric"
            value={state.number}
            maxLength={6}
            onChange={(e) => setField('number')(e.target.value)}
          />
        )}
      </AdminFormField>
      <OutfitShortLink number={state.initialNumber} origin={siteUrl} />
      <AdminFormField id="outfit-seo" label="Mô tả SEO" error={errors.seoDescription}>
        {(control) => (
          <textarea
            {...control}
            rows={3}
            value={state.seoDescription}
            maxLength={300}
            onChange={(e) => setField('seoDescription')(e.target.value)}
          />
        )}
      </AdminFormField>
      <AdminFormField
        id="outfit-arrows"
        label="Mũi tên nối sản phẩm"
        hint="Chọn có mũi tên để nối từng món với vị trí trên người mẫu"
        error={errors.showArrows}
      >
        {(control) => (
          <select {...control} value={String(state.showArrows)} onChange={(e) => dispatch({ type: 'showArrows', value: e.target.value === 'true' })}>
            <option value="false">Không có mũi tên</option>
            <option value="true">Có mũi tên</option>
          </select>
        )}
      </AdminFormField>
      <CollectionPicker
        value={state.collectionIds}
        error={errors.collectionIds}
        onChange={(ids) => dispatch({ type: 'collections', ids })}
      />
      <MediaDropzone
        id="outfit-model-image"
        kind="model"
        label="Đổi ảnh người mẫu"
        hint="Các điểm đã đặt giữ nguyên vị trí theo phần trăm"
        onUploaded={(image) => dispatch({ type: 'modelImage', image })}
      />
    </AdminPanel>
  );
}
