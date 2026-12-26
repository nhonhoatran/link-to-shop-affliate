import { parse, type DefaultTreeAdapterMap } from 'parse5';
import type { AppContext } from '../../lib/app-context';
import { guardedGet, readBodyCapped } from '../guarded-https';

type Node = DefaultTreeAdapterMap['node'];

export interface DriveEntry {
  id: string;
  name: string;
  folder: boolean;
}

/** Google answered, but not with the folder: it is private, deleted or not a folder. */
export class DriveFolderNotSharedError extends Error {
  constructor() {
    super('Drive folder not shared');
    this.name = 'DriveFolderNotSharedError';
  }
}

const NOT_SHARED_STATUSES: readonly (number | undefined)[] = [400, 401, 403, 404];
const MAX_LISTING_BYTES = 5 * 1024 * 1024;
const ENTRY_LINK = /^https:\/\/drive\.google\.com\/(drive\/folders|file\/d)\/([A-Za-z0-9_-]{10,})/;

const textOf = (node: Node): string => ('value' in node ? node.value : 'childNodes' in node ? node.childNodes.map(textOf).join('') : '');

const readEntries = (html: string): DriveEntry[] => {
  const entries: DriveEntry[] = [];
  const visit = (node: Node): void => {
    if ('tagName' in node && node.tagName === 'a') {
      const link = ENTRY_LINK.exec(node.attrs.find(({ name }) => name === 'href')?.value ?? '');
      if (link) entries.push({ id: link[2]!, name: textOf(node).trim(), folder: link[1] === 'drive/folders' });
      return;
    }
    if ('childNodes' in node) node.childNodes.forEach(visit);
  };
  visit(parse(html));
  return entries;
};

/**
 * Lists a folder shared with "anyone with the link" through Drive's embeddable view: the Sheet's API key is limited to
 * the Sheets API, so the Drive API refuses it.
 */
export const listDriveFolder = ({ env, io }: Pick<AppContext, 'env' | 'io'>, folderId: string): Promise<DriveEntry[]> =>
  guardedGet(`https://drive.google.com/embeddedfolderview?id=${folderId}`, {
    timeoutMs: env.REMOTE_IMAGE_FETCH_TIMEOUT_MS,
    maxRedirects: 3,
    headers: { Accept: 'text/html' },
    lookup: io?.lookup,
    request: io?.request,
  }, async (response) => {
    if (response.statusCode !== 200) {
      response.destroy();
      if (NOT_SHARED_STATUSES.includes(response.statusCode)) throw new DriveFolderNotSharedError();
      throw new Error(`Drive folder page answered HTTP ${response.statusCode}`);
    }
    const html = (await readBodyCapped(response, MAX_LISTING_BYTES)).toString('utf8');
    const entries = readEntries(html);
    // A sign-in or error page also answers 200; it must not pass for an empty folder.
    if (entries.length === 0 && !html.includes('flip-entries')) throw new DriveFolderNotSharedError();
    return entries;
  });
