import {
  AI_DEFAULT_PROMPTS,
  AI_PROMPT_FEATURES,
  DEFAULT_AI_LIMITS,
  type AdminAiSettingsDto,
  type AiPromptFeature,
  type AiSettingsInput,
} from '@under30ss/shared';
import type { AiLimitKey } from './settings-ai-copy';
import { parseAdminIntegerInput } from '@/lib/parse-admin-integer-input';

export interface AiFeatureValues {
  enabled: boolean;
  /** Pre-filled with the default text until a custom prompt is saved. */
  prompt: string;
}

export interface AiValues {
  baseUrl: string;
  model: string;
  /** A new key typed by the admin; empty keeps the saved one. */
  apiKey: string;
  /** Last characters of the saved key, null when none is saved. */
  apiKeyHint: string | null;
  removeApiKey: boolean;
  limits: Record<AiLimitKey, string>;
  features: Record<AiPromptFeature, AiFeatureValues>;
  includeItemImages: boolean;
}

export const AI_LIMIT_KEYS = Object.keys(DEFAULT_AI_LIMITS) as AiLimitKey[];

const normalize = (text: string): string => text.trim().replace(/\r\n/g, '\n');

export const defaultAiPrompt = (feature: AiPromptFeature): string => AI_DEFAULT_PROMPTS[feature].text;

export const isDefaultAiPrompt = (feature: AiPromptFeature, text: string): boolean => normalize(text) === normalize(defaultAiPrompt(feature));

const fromFeature = (feature: AiPromptFeature, saved: AdminAiSettingsDto | undefined): AiFeatureValues => ({
  enabled: saved?.features?.[feature]?.enabled ?? true,
  prompt: saved?.features?.[feature]?.prompt ?? defaultAiPrompt(feature),
});

export const fromAdminAi = (saved: AdminAiSettingsDto | undefined): AiValues => ({
  baseUrl: saved?.provider?.baseUrl ?? '',
  model: saved?.provider?.model ?? '',
  apiKey: '',
  apiKeyHint: saved?.provider?.apiKeyHint ?? null,
  removeApiKey: false,
  limits: Object.fromEntries(AI_LIMIT_KEYS.map((key) => [key, saved?.limits?.[key]?.toString() ?? ''])) as Record<AiLimitKey, string>,
  features: Object.fromEntries(AI_PROMPT_FEATURES.map((feature) => [feature, fromFeature(feature, saved)])) as Record<AiPromptFeature, AiFeatureValues>,
  includeItemImages: saved?.features?.imagePrompts?.includeItemImages ?? true,
});

const optionalText = <K extends string>(name: K, value: string): Partial<Record<K, string>> =>
  (value.trim() === '' ? {} : { [name]: value.trim() }) as Partial<Record<K, string>>;

// A blank or default prompt is left out so the server falls back to the versioned default.
const toFeatureInput = ({ enabled, prompt }: AiFeatureValues, feature: AiPromptFeature) => ({
  enabled,
  ...(prompt.trim() === '' || isDefaultAiPrompt(feature, prompt) ? {} : { prompt: prompt.trim() }),
});

export const toAiInput = (ai: AiValues): AiSettingsInput => ({
  // The key is write-only: sent only when typed (replace) or removed (null); otherwise the saved one is kept.
  provider: {
    ...optionalText('baseUrl', ai.baseUrl),
    ...optionalText('model', ai.model),
    ...(ai.removeApiKey ? { apiKey: null } : optionalText('apiKey', ai.apiKey)),
  },
  // Blank is left out (system default); 'invalid' becomes NaN so the schema flags the field and blocks the save.
  limits: Object.fromEntries(AI_LIMIT_KEYS.flatMap((key) => {
    const parsed = parseAdminIntegerInput(ai.limits[key]);
    return parsed === null ? [] : [[key, parsed === 'invalid' ? Number.NaN : parsed]];
  })),
  features: {
    content: toFeatureInput(ai.features.content, 'content'),
    imagePrompts: { ...toFeatureInput(ai.features.imagePrompts, 'imagePrompts'), includeItemImages: ai.includeItemImages },
    imageCheck: toFeatureInput(ai.features.imageCheck, 'imageCheck'),
    posterImport: toFeatureInput(ai.features.posterImport, 'posterImport'),
  },
});
