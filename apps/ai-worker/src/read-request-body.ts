import type { IncomingMessage } from 'node:http';

export class BodyTooLargeError extends Error {}

export const readRequestBody = (req: IncomingMessage, maxBytes: number): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    if (Number(req.headers['content-length'] ?? 0) > maxBytes) return reject(new BodyTooLargeError());
    const chunks: Buffer[] = [];
    let size = 0;
    const onData = (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxBytes) { chunks.length = 0; reject(new BodyTooLargeError()); return; }
      chunks.push(chunk);
    };
    req.on('data', onData);
    req.once('end', () => {
      req.off('data', onData);
      const body = Buffer.concat(chunks, size);
      chunks.length = 0;
      resolve(body);
    });
    req.once('error', reject);
    req.once('close', () => reject(new Error('Kết nối bị đóng khi đang nhận body')));
  });
