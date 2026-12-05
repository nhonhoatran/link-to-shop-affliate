import { API_PATHS, type AiJobDto, type AiSettingsInput } from '@under30ss/shared';
import { getAiRuntime } from '../../src/services/ai/ai-job-runtime';
import { adminApi } from './content-api';
import { FAKE_WORKER_TOKEN, startFakeWorker, waitFor, type FakeWorker } from './fake-ai-worker';
import { TEST_ORIGIN, loggedInAgent, startTestApp, type TestApp } from './test-app';

export const PROVIDER_KEY = 'sk-provider-0123456789-abcdWXYZ';
const SITE = { siteName: 'Under30ss', seoTitle: 'Under30ss', seoDescription: '' };

export interface AiTestKit {
  app: TestApp;
  worker: FakeWorker;
  api: ReturnType<typeof adminApi>;
  /** Uploads one file to the attachment endpoint; resolves to the raw response. */
  upload(file: Buffer, filename?: string, contentType?: string): Promise<{ status: number; body: { id: string; width: number; height: number } }>;
  /** Replaces the saved AI settings (absent fields reset to defaults, like the real form). */
  saveAi(ai: AiSettingsInput): Promise<void>;
  createJob(body: Record<string, unknown>): Promise<AiJobDto>;
  getJob(id: string): Promise<AiJobDto>;
  waitStatus(id: string, status: AiJobDto['status']): Promise<AiJobDto>;
  stop(): Promise<void>;
}

export const startAiTestKit = async (envOverrides: Record<string, string> = {}): Promise<AiTestKit> => {
  const worker = await startFakeWorker();
  const app = await startTestApp({ AI_WORKER_URL: worker.url, AI_WORKER_TOKEN: FAKE_WORKER_TOKEN, ...envOverrides });
  const agent = await loggedInAgent(app);
  const api = adminApi(agent);
  const saveAi = async (ai: AiSettingsInput) => {
    const response = await api.put(API_PATHS.admin.settings, { ...SITE, ai });
    if (response.status !== 200) throw new Error(`save ai settings failed: ${response.status}`);
  };
  const getJob = async (id: string) => (await api.get(`/api/admin/ai/jobs/${id}`)).body as AiJobDto;
  await saveAi({ provider: { apiKey: PROVIDER_KEY } });
  await getAiRuntime(app.ctx).start();
  return {
    app, worker, api, saveAi, getJob,
    upload: (file, filename = 'photo.png', contentType = 'image/png') =>
      agent.post('/api/admin/ai/attachments').set('Origin', TEST_ORIGIN).attach('file', file, { filename, contentType }),
    createJob: async (body) => {
      const response = await api.post('/api/admin/ai/jobs', body);
      if (response.status !== 201) throw new Error(`create job failed: ${response.status} ${JSON.stringify(response.body)}`);
      return response.body.job as AiJobDto;
    },
    waitStatus: (id, status) => waitFor(async () => {
      const job = await getJob(id);
      return job.status === status ? job : undefined;
    }),
    stop: async () => {
      await getAiRuntime(app.ctx).stop();
      await app.stop();
      await worker.stop();
    },
  };
};
