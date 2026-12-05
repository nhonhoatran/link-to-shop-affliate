import {
  AI_API_KEY_HINT_LENGTH,
  AI_DEFAULT_PROMPTS,
  AI_PROMPT_FEATURES,
  adminAiSettingsSchema,
  aiSettingsInputSchema,
  resolveAiSettings,
  type AdminAiSettingsDto,
  type AiSettingsInput,
  type ResolvedAiSettings,
} from '@under30ss/shared';
import { badRequest } from '../../lib/app-error';
import { SettingsModel, type SettingsDoc } from '../../models/settings-model';

export interface AiRuntimeSettings {
  settings: ResolvedAiSettings;
  /** Null until a key is saved. Server-only: it must never reach a DTO, a log line or a job record. */
  apiKey: string | null;
}

const shape = aiSettingsInputSchema.shape;
const providerShape = shape.provider.unwrap().shape;
const limitsShape = shape.limits.unwrap().shape;
const featuresShape = shape.features.unwrap().shape;

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** Keeps every field that is still valid on its own and drops the rest, so a stricter ceiling in a later
 * release resets one value instead of a whole group (which would re-enable features or lose custom prompts). */
const pickValid = (raw: unknown, fields: Record<string, { safeParse: (value: unknown) => { success: boolean; data?: unknown } }>) => {
  const source = asRecord(raw);
  const kept: Record<string, unknown> = {};
  for (const [name, schema] of Object.entries(fields)) {
    if (source[name] === undefined) continue;
    const parsed = schema.safeParse(source[name]);
    if (parsed.success && parsed.data !== undefined) kept[name] = parsed.data;
  }
  return kept;
};

const parseStoredAi = (raw: unknown): AiSettingsInput => {
  const record = asRecord(raw);
  const features: Record<string, unknown> = {};
  for (const [name, schema] of Object.entries(featuresShape)) {
    const kept = pickValid(record.features && asRecord(record.features)[name], schema.unwrap().shape);
    if (Object.keys(kept).length > 0) features[name] = kept;
  }
  const provider = pickValid(record.provider, providerShape);
  const limits = pickValid(record.limits, limitsShape);
  return {
    ...(Object.keys(provider).length > 0 ? { provider } : {}),
    ...(Object.keys(limits).length > 0 ? { limits } : {}),
    ...(Object.keys(features).length > 0 ? { features } : {}),
  } as AiSettingsInput;
};

const loadStoredAi = async (): Promise<AiSettingsInput> =>
  parseStoredAi((await SettingsModel.findOne({ singleton: 'site' }, { ai: 1 }).lean<Pick<SettingsDoc, 'ai'>>())?.ai);

export const toAdminAi = (raw: unknown): AdminAiSettingsDto => {
  const { provider, limits, features } = parseStoredAi(raw);
  const { apiKey, ...visible } = provider ?? {};
  return adminAiSettingsSchema.parse({
    ...(limits ? { limits } : {}),
    ...(features ? { features } : {}),
    provider: { ...visible, apiKeyHint: apiKey ? apiKey.slice(-AI_API_KEY_HINT_LENGTH) : null },
  });
};

export const loadAiRuntimeSettings = async (): Promise<AiRuntimeSettings> => {
  const stored = await loadStoredAi();
  return { settings: resolveAiSettings(stored), apiKey: stored.provider?.apiKey ?? null };
};

const sameText = (a: string, b: string): boolean => a.trim().replace(/\r\n/g, '\n') === b.trim().replace(/\r\n/g, '\n');

/** Features without a prompt of their own fall back to the versioned default, so a copy of the default is not stored. */
const cleanFeatures = (features: NonNullable<AiSettingsInput['features']>): Record<string, Record<string, unknown>> => {
  const cleaned: Record<string, Record<string, unknown>> = {};
  for (const feature of AI_PROMPT_FEATURES) {
    const { prompt, ...rest } = features[feature] ?? {};
    const own = { ...rest, ...(prompt !== undefined && !sameText(prompt, AI_DEFAULT_PROMPTS[feature].text) ? { prompt } : {}) };
    if (Object.keys(own).length > 0) cleaned[feature] = own;
  }
  return cleaned;
};

/** Dotted $set/$unset paths: an absent field is cleared, except apiKey, which is kept unless it is null. */
export const toAiUpdate = (input: AiSettingsInput): { set: Record<string, unknown>; unset: Record<string, 1> } => {
  const set: Record<string, unknown> = {};
  const unset: Record<string, 1> = {};
  const assign = (path: string, value: unknown) => {
    if (value === undefined) unset[path] = 1;
    else set[path] = value;
  };
  assign('ai.provider.baseUrl', input.provider?.baseUrl);
  assign('ai.provider.model', input.provider?.model);
  if (input.provider?.apiKey === null) unset['ai.provider.apiKey'] = 1;
  else if (input.provider?.apiKey !== undefined) set['ai.provider.apiKey'] = input.provider.apiKey;
  const limits = input.limits && Object.keys(input.limits).length > 0 ? input.limits : undefined;
  assign('ai.limits', limits);
  const features = input.features ? cleanFeatures(input.features) : {};
  assign('ai.features', Object.keys(features).length > 0 ? features : undefined);
  return { set, unset };
};

/** Dotted paths cannot be written under a stored `ai` that is not an object; drop such a value so the admin can save. */
export const repairStoredAi = async (): Promise<void> => {
  await SettingsModel.updateOne({ singleton: 'site', ai: { $exists: true, $not: { $type: 'object' } } }, { $unset: { ai: 1 } });
};

/** A prompt is sent to the provider and shown in job records, so it must never carry the key. */
export const assertNoKeyInPrompts = async (input: AiSettingsInput): Promise<void> => {
  if (!input.features) return;
  // The saved key is checked too even when it is being replaced: an old key must not end up in a prompt either.
  const keys = [input.provider?.apiKey, (await loadStoredAi()).provider?.apiKey].filter((key): key is string => Boolean(key));
  if (keys.length === 0) return;
  for (const feature of AI_PROMPT_FEATURES) {
    const prompt = input.features[feature]?.prompt;
    if (prompt && keys.some((key) => prompt.includes(key))) {
      const message = 'Prompt không được chứa API key';
      throw badRequest(message, { [`ai.features.${feature}.prompt`]: message });
    }
  }
};
