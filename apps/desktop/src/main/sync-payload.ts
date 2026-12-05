import { createHash } from 'node:crypto';
import { buildImportCommitContent, serializeImportPayload, type ImportCommit } from '@under30ss/shared';
import type { StoredFile } from './session-store';

export const syncOperationId = (file: StoredFile): string => `${file.id}-r${file.revision}`;
export const createSyncPayload = (file: StoredFile): ImportCommit => {
  if (file.approvedRevision !== file.revision) throw new Error('Bản nháp chưa được duyệt ở phiên bản hiện tại');
  const content = buildImportCommitContent({ draft: file.draft, modelMediaId: file.modelAssetId, itemMediaIds: file.itemAssetIds });
  return { ...content, payloadHash: createHash('sha256').update(serializeImportPayload(content)).digest('hex') };
};
