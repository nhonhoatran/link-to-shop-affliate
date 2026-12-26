'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { API_PATHS, DEFAULT_SHEET_SYNC_SETTINGS, settingsInputSchema, type AdminSettingsDto, type DriveConnectionDto, type DriveConnectResult } from '@under30ss/shared';
import { useAdminToast } from '@/components/admin/shell/use-admin-toast';
import { useFormSubmit } from '@/hooks/admin/use-form-submit';
import type { SaveStatus } from '@/hooks/admin/use-outfit-actions';
import { apiFetch } from '@/lib/api-client-browser';
import styles from './admin.module.css';
import editorStyles from './admin-editor.module.css';
import formStyles from './admin-form.module.css';
import { AdminPanel } from './admin-panel';
import { EditorTabs, type EditorTabPanel } from './editor-tabs';
import { FormError } from './field-error';
import { SaveStatusText } from './save-status-text';
import { CLIENT_NOT_SAVED_MESSAGE } from './settings/drive-connection-copy';
import { SettingsAnnouncementFields } from './settings/settings-announcement-fields';
import { SettingsCheckboxField } from './settings/settings-checkbox-field';
import { SettingsCollectionsNavFields } from './settings/settings-collections-nav-fields';
import { SettingsContactFields } from './settings/settings-contact-fields';
import { SettingsDriveConnectionPanel } from './settings/settings-drive-connection-panel';
import { SettingsFooterColumnsEditor } from './settings/settings-footer-columns-editor';
import { localizeSettingsErrors } from './settings/settings-form-errors';
import { fromAdminSettings, fromGoogleSheet, toSettingsInput, type SettingsFormState } from './settings/settings-form-state';
import { SettingsGoogleSheetFields } from './settings/settings-google-sheet-fields';
import { SettingsHomeModeField } from './settings/settings-home-mode-field';
import { SettingsNewsletterConsentFields } from './settings/settings-newsletter-consent-fields';
import { SettingsProductImageFields } from './settings/settings-product-image-fields';
import { SettingsSiteFields } from './settings/settings-site-fields';
import { SettingsSocialLinksEditor } from './settings/settings-social-links-editor';
import { DEFAULT_SETTINGS_TAB, SETTINGS_TABS, type SettingsTabId } from './settings/settings-tabs';
import { useSettingsTabs } from './settings/use-settings-tabs';
import { SettingsListingFields } from './settings-listing-fields';

interface SettingsFormProps {
  initial: AdminSettingsDto;
  initialTab?: SettingsTabId;
  drive?: { connection: DriveConnectionDto; result: DriveConnectResult | null };
}

/** One form split into tabs: every tab stays mounted, so edits on several tabs are kept and saved together. */
export function SettingsForm({ initial, initialTab = DEFAULT_SETTINGS_TAB, drive }: SettingsFormProps) {
  const [state, setState] = useState<SettingsFormState>(() => fromAdminSettings(initial));
  const schedule = initial.sheetSync ?? DEFAULT_SHEET_SYNC_SETTINGS;
  const [enabled, setEnabled] = useState(schedule.autoSyncEnabled);
  const [interval, setIntervalMinutes] = useState(String(schedule.syncIntervalMinutes));
  const [publishCollections, setPublishCollections] = useState(schedule.publishCollectionsOnSync);
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const driveClientUnsent = useRef(false);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const { pending, formError, fieldErrors, handle } = useFormSubmit();
  const toast = useAdminToast();
  const errors = useMemo(() => localizeSettingsErrors(fieldErrors, state), [fieldErrors, state]);
  const tabs = useSettingsTabs(initialTab, formRef, fieldErrors);

  const change = (patch: Partial<SettingsFormState>) => {
    setDirty(true);
    setState((current) => ({ ...current, ...patch }));
  };

  const onSubmit = handle(
    settingsInputSchema,
    () => ({
      ...toSettingsInput(state),
      ...(enabled !== schedule.autoSyncEnabled || Number(interval) !== schedule.syncIntervalMinutes || publishCollections !== schedule.publishCollectionsOnSync
        ? { sheetSync: { ...schedule, autoSyncEnabled: enabled, syncIntervalMinutes: Number(interval), publishCollectionsOnSync: publishCollections } }
        : {}),
    }),
    async (data) => {
      const saved = await apiFetch<AdminSettingsDto>(API_PATHS.admin.settings, { method: 'PUT', json: data });
      // Clears the typed keys (never shown again) and shows the Sheet ID taken out of a pasted link.
      setState((current) => ({
        ...current,
        googleSheet: fromGoogleSheet(saved.googleSheet),
      }));
      setDirty(false);
      setSaved(true);
      if (driveClientUnsent.current) toast.error(CLIENT_NOT_SAVED_MESSAGE);
      else toast.success('Đã lưu cài đặt');
      router.refresh();
    },
  );

  const failed = formError !== null || Object.keys(fieldErrors).length > 0;
  const saveStatus: SaveStatus = pending ? 'saving' : failed ? 'error' : saved ? 'saved' : 'idle';

  const content: Record<SettingsTabId, ReactNode> = {
    general: (
      <>
        <SettingsSiteFields values={state} errors={errors} onChange={change} />
        <SettingsContactFields values={state} errors={errors} onChange={change} />
      </>
    ),
    display: (
      <>
        <AdminPanel id="settings-announcement" title="Dải thông báo">
          <SettingsAnnouncementFields
            values={state.announcement}
            errors={errors}
            onChange={(patch) => change({ announcement: { ...state.announcement, ...patch } })}
          />
        </AdminPanel>
        <AdminPanel id="settings-listing" title="Danh sách">
          <SettingsHomeModeField value={state.homeMode} onChange={(homeMode) => change({ homeMode })} />
          <SettingsListingFields values={state} errors={errors} onChange={(name, value) => change({ [name]: value })} />
        </AdminPanel>
        <AdminPanel id="settings-collections" title="Bộ sưu tập">
          <SettingsCollectionsNavFields
            enabled={state.collectionsNavEnabled}
            label={state.collectionsLabel}
            errors={errors}
            onEnabledChange={(collectionsNavEnabled) => change({ collectionsNavEnabled })}
            onLabelChange={(collectionsLabel) => change({ collectionsLabel })}
          />
        </AdminPanel>
      </>
    ),
    newsletter: (
      <AdminPanel id="settings-newsletter" title="Bản tin">
        <SettingsNewsletterConsentFields
          values={state.newsletterConsent}
          version={initial.newsletterConsentVersion ?? null}
          errors={errors}
          onChange={(patch) => change({ newsletterConsent: { ...state.newsletterConsent, ...patch } })}
        />
      </AdminPanel>
    ),
    footer: (
      <AdminPanel id="settings-footer" title="Chân trang">
        <SettingsFooterColumnsEditor columns={state.columns} errors={errors} onChange={(columns) => change({ columns })} />
        <SettingsSocialLinksEditor rows={state.social} errors={errors} onChange={(social) => change({ social })} />
      </AdminPanel>
    ),
    google: (
      <>
        <AdminPanel id="settings-schedule" title="Lịch đồng bộ">
          <label>
            <input type="checkbox" checked={enabled} onChange={(event) => { setEnabled(event.target.checked); setDirty(true); }} />
            Tự động nhập outfit và ghép bộ sưu tập
          </label>
          <label>
            Chu kỳ chạy (phút)
            <input type="number" value={interval} onChange={(event) => { setIntervalMinutes(event.target.value); setDirty(true); }} />
          </label>
          {errors['sheetSync.syncIntervalMinutes'] && <span role="alert">{errors['sheetSync.syncIntervalMinutes']}</span>}
          <SettingsCheckboxField
            id="settings-publish-collections-on-sync"
            label="Tự đăng bộ sưu tập khi đồng bộ"
            hint={`Bật: bộ sưu tập trong Sheet được đăng ngay khi có ảnh bìa và ít nhất một outfit đã đăng, không xét cột Trạng thái. Tắt: chỉ đăng khi cột Trạng thái ghi ${schedule.publishStatusWords.map((word) => `“${word}”`).join(' hoặc ')}.`}
            checked={publishCollections}
            onChange={(checked) => { setPublishCollections(checked); setDirty(true); }}
          />
        </AdminPanel>
        <SettingsGoogleSheetFields
          values={state.googleSheet}
          errors={errors}
          onChange={(patch) => change({ googleSheet: { ...state.googleSheet, ...patch } })}
        />
        {drive ? (
          <SettingsDriveConnectionPanel
            initial={drive.connection}
            result={drive.result}
            dirty={dirty}
            onUnsentChange={(unsent) => { driveClientUnsent.current = unsent; }}
          />
        ) : null}
        <SettingsProductImageFields
          values={state.productImages}
          errors={errors}
          onChange={(patch) => change({ productImages: { ...state.productImages, ...patch } })}
        />
      </>
    ),
  };
  // The stack goes on an inner div: its display rule would override the panel's `hidden` attribute.
  const panels: EditorTabPanel<SettingsTabId>[] = SETTINGS_TABS.map((tab) => ({
    id: tab.id,
    label: tab.label,
    content: <div className={styles.stack}>{content[tab.id]}</div>,
  }));

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className={`${styles.stack} ${editorStyles.root}`}>
      <FormError message={formError} />
      <EditorTabs
        label="Nhóm cài đặt"
        panels={panels}
        active={tabs.active}
        onActiveChange={tabs.select}
        errorTabs={tabs.errorTabs}
        wide={false}
        persistent
      />
      <div className={formStyles.formActions}>
        <SaveStatusText status={saveStatus} dirty={dirty} />
        <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={pending}>
          Lưu
        </button>
      </div>
    </form>
  );
}
