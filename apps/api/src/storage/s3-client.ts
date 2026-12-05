import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { Env } from '../config/env-config';

export interface PutObjectParams {
  key: string;
  body: Buffer;
  contentType: string;
  cacheControl: string;
}

export interface ObjectStorage {
  putObject(params: PutObjectParams): Promise<void>;
  /** Rejects when the object is larger than `maxBytes`, so a bad key cannot pull an unbounded body into memory. */
  getObject(key: string, maxBytes: number): Promise<Buffer>;
  /** S3 deletes are idempotent: a missing key is not an error. */
  deleteObject(key: string): Promise<void>;
}

/** The only S3 surface we use; tests inject a recorder here. */
export interface S3Sender {
  send(command: PutObjectCommand | GetObjectCommand | DeleteObjectCommand): Promise<unknown>;
}

interface ObjectOutput {
  Body?: { transformToByteArray(): Promise<Uint8Array>; destroy?: () => void };
  ContentLength?: number;
}

export const isMissingObject = (error: unknown): boolean => {
  const name = (error as { name?: string } | null)?.name;
  return name === 'NoSuchKey' || name === 'NotFound';
};

export const createS3Storage = (env: Env, sender?: S3Sender): ObjectStorage => {
  const client: S3Sender =
    sender ??
    new S3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
    });
  return {
    async putObject({ key, body, contentType, cacheControl }) {
      await client.send(
        new PutObjectCommand({
          Bucket: env.S3_BUCKET,
          Key: key,
          Body: body,
          ContentType: contentType,
          CacheControl: cacheControl,
        }),
      );
    },
    async getObject(key, maxBytes) {
      const output = (await client.send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }))) as ObjectOutput;
      if (!output.Body) throw new Error('Object has no body');
      if (output.ContentLength !== undefined && output.ContentLength > maxBytes) {
        // An unread body keeps its socket busy, which can exhaust the connection pool.
        output.Body.destroy?.();
        throw new Error('Object is larger than the allowed size');
      }
      const bytes = Buffer.from(await output.Body.transformToByteArray());
      if (bytes.length > maxBytes) throw new Error('Object is larger than the allowed size');
      return bytes;
    },
    async deleteObject(key) {
      await client.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
    },
  };
};
