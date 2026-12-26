'use client';

import { useEffect, useState, type KeyboardEvent } from 'react';
import {
  connectDriveRequestSchema,
  PRODUCT_IMAGE_API_PATHS,
  type ConnectDriveResponse,
  type DisconnectDriveResponse,
  type DriveConnectionDto,
  type DriveConnectResult,
} from '@under30ss/shared';
import { useAdminToast } from '@/components/admin/shell/use-admin-toast';
import { useRedirectOnUnauthorized } from '@/hooks/admin/use-redirect-on-unauthorized';
import { DRIVE_PANEL_HASH } from '@/lib/admin-paths';
import { apiFetch } from '@/lib/api-client-browser';
import styles from '../admin.module.css';
import { AdminFormField } from '../admin-form-field';
import { AdminPanel } from '../admin-panel';
import { ConfirmDialog } from '../confirm-dialog';
import { describeApiFailure } from '../describe-api-failure';
import { FormError } from '../field-error';
import { StatusMessage } from '../save-status-text';
import type { FieldErrors } from '../validation-messages';
import driveStyles from './settings-drive-connection.module.css';
import { CONNECT_RESULT_MESSAGES, RECONNECT_MESSAGE, REVOKE_FAILED_MESSAGE, UNSAVED_MESSAGE } from './drive-connection-copy';
import { DriveSetupGuide } from './drive-setup-guide';

interface SettingsDriveConnectionPanelProps {
  initial: DriveConnectionDto;
  /** Outcome of the Google sign-in the browser just came back from. */
  result: DriveConnectResult | null;
  /** The settings form holds unsaved edits, which leaving for Google would lose. */
  dirty: boolean;
  /** Told whether the client fields hold something only the connect button saves. */
  onUnsentChange?: (unsent: boolean) => void;
  navigate?: (url: string) => void;
}

const CLIENT_ID_FIELD = 'settings-drive-client-id';
const CLIENT_SECRET_FIELD = 'settings-drive-client-secret';

const openPage = (url: string): void => window.location.assign(url);

export function SettingsDriveConnectionPanel({ initial, result, dirty, onUnsentChange, navigate = openPage }: SettingsDriveConnectionPanelProps) {
  const toast = useAdminToast();
  const redirectToLogin = useRedirectOnUnauthorized();
  const [connection, setConnection] = useState(initial);
  // Coming back from a failed switch to another Google app: that app stays filled in, ready for another try.
  const attemptedId = (result && result !== 'connected' ? initial.pendingClientId : null) ?? initial.clientId;
  const [clientId, setClientId] = useState(attemptedId ?? '');
  const [clientSecret, setClientSecret] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(result && result !== 'connected' ? CONNECT_RESULT_MESSAGES[result] : null);
  const [pending, setPending] = useState<'connect' | 'disconnect' | null>(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.hash !== DRIVE_PANEL_HASH) return;
    // The router does not scroll to the hash here, and the panel sits below the fold.
    const frame = requestAnimationFrame(() => document.querySelector(DRIVE_PANEL_HASH)?.scrollIntoView?.({ block: 'start' }));
    // A reload must not repeat the outcome of an old sign-in, or jump here again.
    url.searchParams.delete('drive');
    url.hash = '';
    const timer = setTimeout(() => window.history.replaceState(window.history.state, '', url), 0);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const field = errors.clientId ? CLIENT_ID_FIELD : errors.clientSecret ? CLIENT_SECRET_FIELD : null;
    if (field) document.getElementById(field)?.focus();
  }, [errors]);

  const typedId = clientId.trim();
  const refused = result === 'bad-client' && typedId === attemptedId;
  const secretSaved = !refused && typedId !== '' && ((connection.hasClientSecret && typedId === connection.clientId) || typedId === connection.pendingClientId);
  const otherClient = typedId !== (connection.clientId ?? '') || clientSecret.trim() !== '';

  const editClient = (id: string, secret: string) => {
    setClientId(id);
    setClientSecret(secret);
    onUnsentChange?.(secret.trim() !== '' || (id.trim() !== '' && id.trim() !== attemptedId));
  };

  const connect = async () => {
    setMessage(null);
    setErrors({});
    if (dirty) {
      setMessage(UNSAVED_MESSAGE);
      return;
    }
    const parsed = connectDriveRequestSchema.safeParse({ clientId, ...(clientSecret.trim() ? { clientSecret } : {}) });
    const invalid = new Set(parsed.error?.issues.map((issue) => String(issue.path[0])));
    const missingSecret = !clientSecret.trim() && !secretSaved;
    if (!parsed.success || missingSecret) {
      setErrors({
        ...(invalid.has('clientId') ? { clientId: 'Dán Client ID, có đuôi .apps.googleusercontent.com' } : {}),
        ...(invalid.has('clientSecret') || missingSecret ? { clientSecret: 'Dán Client secret của Client ID này' } : {}),
      });
      return;
    }
    setPending('connect');
    try {
      const { url } = await apiFetch<ConnectDriveResponse>(PRODUCT_IMAGE_API_PATHS.driveConnect, { method: 'POST', json: parsed.data });
      navigate(url);
    } catch (error) {
      setPending(null);
      if (redirectToLogin(error)) return;
      const failure = describeApiFailure(error);
      setErrors(failure.fields);
      setMessage(failure.message);
    }
  };

  const disconnect = async () => {
    setConfirming(false);
    setMessage(null);
    setPending('disconnect');
    try {
      const { revoked, ...next } = await apiFetch<DisconnectDriveResponse>(PRODUCT_IMAGE_API_PATHS.drive, { method: 'DELETE' });
      setConnection(next);
      editClient(next.clientId ?? '', '');
      if (revoked) toast.success('Đã ngắt kết nối Google Drive');
      else setMessage(REVOKE_FAILED_MESSAGE);
    } catch (error) {
      if (!redirectToLogin(error)) setMessage(describeApiFailure(error).message);
    } finally {
      setPending(null);
    }
  };

  // These inputs sit inside the settings form, where Enter would save the settings instead.
  const connectOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    void connect();
  };

  const linked = connection.connected || connection.needsReconnect;
  const connectLabel = otherClient ? 'Kết nối Google Drive' : connection.connected ? 'Đổi thư mục' : connection.needsReconnect ? 'Kết nối lại' : 'Kết nối Google Drive';
  const connectButton = (
    <button
      type="button"
      className={`${styles.btn} ${connection.connected && !otherClient ? styles.btnSecondary : styles.btnPrimary}`}
      disabled={pending !== null}
      onClick={() => void connect()}
    >
      {pending === 'connect' ? 'Đang mở Google…' : connectLabel}
    </button>
  );
  const clientFields = (
    <>
      <DriveSetupGuide redirectUri={connection.redirectUri} />
      <AdminFormField id={CLIENT_ID_FIELD} label="Client ID" error={errors.clientId}>
        {(control) => (
          <input {...control} autoComplete="off" spellCheck={false} placeholder="….apps.googleusercontent.com" value={clientId}
            onChange={(event) => editClient(event.target.value, clientSecret)} onKeyDown={connectOnEnter} />
        )}
      </AdminFormField>
      <AdminFormField
        id={CLIENT_SECRET_FIELD}
        label="Client secret"
        hint={secretSaved ? 'Đã lưu. Để trống để dùng lại.' : 'Google chỉ hiện một lần lúc tạo. Web lưu lại (mã hoá) khi bấm “Kết nối Google Drive”, không lưu theo nút Lưu.'}
        error={errors.clientSecret}
      >
        {(control) => (
          <input {...control} type="password" autoComplete="new-password" spellCheck={false} value={clientSecret}
            onChange={(event) => editClient(clientId, event.target.value)} onKeyDown={connectOnEnter} />
        )}
      </AdminFormField>
    </>
  );

  return (
    <AdminPanel id="settings-drive" title="Lưu ảnh sản phẩm lên Google Drive">
      <FormError message={message ?? (connection.needsReconnect ? RECONNECT_MESSAGE : null)} />
      {linked && connection.folder ? (
        <p>
          {connection.connected ? 'Đã kết nối. Ảnh được lưu vào thư mục ' : 'Thư mục đang chọn: '}
          <a href={connection.folder.url} target="_blank" rel="noopener noreferrer">{connection.folder.name}</a>.
        </p>
      ) : (
        <p className={styles.hint}>Làm một lần, sau đó bấm nút ở trang Sản phẩm là ảnh tự lên Drive. Web chỉ được đụng tới thư mục được chọn.</p>
      )}
      {linked ? (
        <details className={driveStyles.details} open={Object.keys(errors).length > 0 || result === 'bad-client' || attemptedId !== initial.clientId || undefined}>
          <summary className={driveStyles.summary}>Đổi ứng dụng Google</summary>
          {clientFields}
        </details>
      ) : (
        clientFields
      )}
      <div className={styles.btnGroup}>
        {connectButton}
        {linked ? (
          <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} disabled={pending !== null} onClick={() => setConfirming(true)}>
            {pending === 'disconnect' ? 'Đang ngắt…' : 'Ngắt kết nối'}
          </button>
        ) : null}
      </div>
      <StatusMessage>{result === 'connected' && connection.connected ? CONNECT_RESULT_MESSAGES.connected : ''}</StatusMessage>
      <ConfirmDialog
        open={confirming}
        title="Ngắt kết nối Google Drive"
        message="Nút lưu ảnh ở trang Sản phẩm sẽ ngưng chạy cho tới khi kết nối lại. Ảnh đã lưu trên Drive vẫn còn nguyên."
        confirmLabel="Ngắt kết nối"
        danger
        onCancel={() => setConfirming(false)}
        onConfirm={() => void disconnect()}
      />
    </AdminPanel>
  );
}
