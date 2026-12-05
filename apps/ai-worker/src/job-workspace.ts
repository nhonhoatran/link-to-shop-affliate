import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { AiWorkerRunRequest } from '@under30ss/shared';
import { PROVIDER_KEY_ENV, buildCodexConfigToml } from './codex-home-config';
import { outputJsonSchema } from './feature-output-registry';

type ImageType = AiWorkerRunRequest['images'][number]['mediaType'];

const EXTENSIONS: Record<ImageType, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const SIGNATURES: Record<ImageType, (bytes: Buffer) => boolean> = {
  'image/png': (bytes) => bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
  'image/jpeg': (bytes) => bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
  'image/webp': (bytes) => bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP',
};

export class InvalidImageError extends Error {}

export interface JobWorkspace {
  directory: string;
  imagePaths: string[];
  schemaPath: string;
  outputPath: string;
  /** Explicit child environment: nothing is inherited from the worker process. */
  childEnv: (apiKey?: string) => NodeJS.ProcessEnv;
  dispose: () => Promise<void>;
}

const PRIVATE_FILE = { mode: 0o600 } as const;

export const createJobWorkspace = async (request: AiWorkerRunRequest, root: string = tmpdir()): Promise<JobWorkspace> => {
  const directory = await mkdtemp(path.join(root, 'u30-ai-'));
  const dispose = () => rm(directory, { recursive: true, force: true });
  try {
    const sub = (name: string) => path.join(directory, name);
    await Promise.all(['images', 'codex-home', 'home', 'tmp'].map((name) => mkdir(sub(name), { mode: 0o700 })));
    const imagePaths: string[] = [];
    for (const [index, image] of request.images.entries()) {
      const bytes = Buffer.from(image.dataBase64, 'base64');
      if (!SIGNATURES[image.mediaType](bytes)) throw new InvalidImageError(`Ảnh thứ ${index + 1} không đúng định dạng ${image.mediaType}`);
      const file = path.join(sub('images'), `image-${index + 1}.${EXTENSIONS[image.mediaType]}`);
      await writeFile(file, bytes, PRIVATE_FILE);
      imagePaths.push(file);
    }
    const schemaPath = sub('schema.json');
    await writeFile(schemaPath, outputJsonSchema(request.feature), PRIVATE_FILE);
    await writeFile(path.join(sub('codex-home'), 'config.toml'), buildCodexConfigToml(request.provider), PRIVATE_FILE);
    const childEnv = (apiKey?: string): NodeJS.ProcessEnv => ({
      PATH: process.env.PATH ?? '/usr/local/bin:/usr/bin:/bin',
      HOME: sub('home'),
      CODEX_HOME: sub('codex-home'),
      TMPDIR: sub('tmp'),
      LANG: 'C.UTF-8',
      ...(apiKey === undefined ? {} : { [PROVIDER_KEY_ENV]: apiKey }),
    });
    return { directory, imagePaths, schemaPath, outputPath: sub('out.json'), childEnv, dispose };
  } catch (error) {
    await dispose();
    throw error;
  }
};
