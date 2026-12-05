import { readFile, stat } from 'node:fs/promises';

export const readBoundedText = async (file: string, maxBytes: number): Promise<string> => {
  if ((await stat(file)).size > maxBytes) throw new Error('Tệp vượt giới hạn đọc');
  const bytes = await readFile(file);
  if (bytes.length > maxBytes) throw new Error('Tệp thay đổi và vượt giới hạn đọc');
  return bytes.toString('utf8');
};
