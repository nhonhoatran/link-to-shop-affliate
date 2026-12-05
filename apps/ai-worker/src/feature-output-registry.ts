import { AI_OUTPUT_JSON_SCHEMAS, AI_OUTPUT_SCHEMAS, type AiFeature } from '@under30ss/shared';

export const outputJsonSchema = (feature: AiFeature): string => JSON.stringify(AI_OUTPUT_JSON_SCHEMAS[feature]);

export type OutputCheck = { ok: true; output: unknown } | { ok: false; message: string };

/** Parses the model's final message and applies the strict per-feature schema; messages never quote the content. */
export const checkFeatureOutput = (feature: AiFeature, text: string): OutputCheck => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, message: 'Kết quả của model không phải JSON hợp lệ' };
  }
  const result = AI_OUTPUT_SCHEMAS[feature].safeParse(parsed);
  if (result.success) return { ok: true, output: result.data };
  const where = [...new Set(result.error.issues.map((issue) => issue.path.join('.') || '(root)'))].slice(0, 10).join(', ');
  return { ok: false, message: `Kết quả của model sai cấu trúc tại: ${where}` };
};
