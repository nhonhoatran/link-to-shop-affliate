import type { AiFeature } from './ai-feature-contract';
import { AI_CONNECTION_TEST_PROMPT, AI_CONNECTION_TEST_PROMPT_VERSION } from './ai-default-prompt-connection-test';
import { AI_CONTENT_PROMPT, AI_CONTENT_PROMPT_VERSION } from './ai-default-prompt-content';
import { AI_IMAGE_CHECK_PROMPT, AI_IMAGE_CHECK_PROMPT_VERSION } from './ai-default-prompt-image-check';
import { AI_IMAGE_PROMPTS_PROMPT, AI_IMAGE_PROMPTS_PROMPT_VERSION } from './ai-default-prompt-image-prompts';
import { DEFAULT_POSTER_PROMPT, DEFAULT_POSTER_PROMPT_VERSION } from './poster-analysis-prompt';

export interface AiPromptTemplate { version: string; text: string }

export const AI_DEFAULT_PROMPTS: Record<AiFeature, AiPromptTemplate> = {
  content: { version: AI_CONTENT_PROMPT_VERSION, text: AI_CONTENT_PROMPT },
  imagePrompts: { version: AI_IMAGE_PROMPTS_PROMPT_VERSION, text: AI_IMAGE_PROMPTS_PROMPT },
  imageCheck: { version: AI_IMAGE_CHECK_PROMPT_VERSION, text: AI_IMAGE_CHECK_PROMPT },
  posterImport: { version: DEFAULT_POSTER_PROMPT_VERSION, text: DEFAULT_POSTER_PROMPT },
  connectionTest: { version: AI_CONNECTION_TEST_PROMPT_VERSION, text: AI_CONNECTION_TEST_PROMPT },
};

export const AI_CUSTOM_PROMPT_VERSION = 'custom';

/** A saved custom prompt wins and is recorded as version `custom`; otherwise the versioned default is used. */
export const resolveAiPrompt = (feature: AiFeature, custom?: string | null): AiPromptTemplate =>
  custom?.trim() ? { version: AI_CUSTOM_PROMPT_VERSION, text: custom.trim() } : AI_DEFAULT_PROMPTS[feature];
