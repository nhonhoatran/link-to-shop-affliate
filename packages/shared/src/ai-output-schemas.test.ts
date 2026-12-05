import { describe, expect, it } from 'vitest';
import { AI_OUTPUT_JSON_SCHEMAS, AI_OUTPUT_SCHEMAS, aiConnectionTestOutputSchema, aiContentOutputSchema,
  aiImageCheckOutputSchema, aiImagePromptsOutputSchema } from './ai-output-schemas';
import { AI_FEATURES } from './ai-feature-contract';
import { IMAGE_CHECK_ITEMS, IMAGE_CHECK_KEYS } from './image-check-items';

const content = { caption: 'Hook', hashtags: '#a #b', pinnedComment: 'Xem chi tiết: {{link}}', reviewReasons: [] };
const allChecks = () => IMAGE_CHECK_KEYS.map((key) => ({ key, verdict: 'pass' as const, note: '', itemIds: [] }));

describe('AI output schemas', () => {
  it('requires the link token in the pinned comment and enforces the ops.content lengths', () => {
    expect(aiContentOutputSchema.parse(content)).toEqual(content);
    expect(aiContentOutputSchema.safeParse({ ...content, pinnedComment: 'no link' }).success).toBe(false);
    expect(aiContentOutputSchema.safeParse({ ...content, caption: 'x'.repeat(4001) }).success).toBe(false);
    expect(aiContentOutputSchema.safeParse({ ...content, hashtags: 'x'.repeat(501) }).success).toBe(false);
    expect(aiContentOutputSchema.safeParse({ ...content, extra: true }).success).toBe(false);
  });
  it('validates image prompt lines', () => {
    const value = { items: [{ itemId: 'a', line: 'cream blazer' }], scene: 's', halfBodyDetails: 'h', shoesFocus: 'f', reviewReasons: [] };
    expect(aiImagePromptsOutputSchema.parse(value)).toEqual(value);
    expect(aiImagePromptsOutputSchema.safeParse({ ...value, scene: 'x'.repeat(201) }).success).toBe(false);
    expect(aiImagePromptsOutputSchema.safeParse({ ...value, items: [{ itemId: 'a', line: 'x'.repeat(201) }] }).success).toBe(false);
  });
  it('requires every checklist key exactly once and a known verdict', () => {
    expect(aiImageCheckOutputSchema.safeParse({ checks: allChecks(), summary: 'ok' }).success).toBe(true);
    expect(aiImageCheckOutputSchema.safeParse({ checks: allChecks().slice(1), summary: 'ok' }).success).toBe(false);
    expect(aiImageCheckOutputSchema.safeParse({ checks: [...allChecks().slice(1), allChecks()[1]], summary: 'ok' }).success).toBe(false);
    expect(aiImageCheckOutputSchema.safeParse({ checks: [{ ...allChecks()[0], key: 'made-up' }, ...allChecks().slice(1)], summary: '' }).success).toBe(false);
    expect(aiImageCheckOutputSchema.safeParse({ checks: [{ ...allChecks()[0], verdict: 'maybe' }, ...allChecks().slice(1)], summary: '' }).success).toBe(false);
  });
  it('accepts only an ok echo for the connection test', () => {
    expect(aiConnectionTestOutputSchema.parse({ ok: true, echo: 'abc' })).toEqual({ ok: true, echo: 'abc' });
    expect(aiConnectionTestOutputSchema.safeParse({ ok: false, echo: 'abc' }).success).toBe(false);
    expect(aiConnectionTestOutputSchema.safeParse({ ok: true, echo: 'x'.repeat(41) }).success).toBe(false);
  });
  it('registers a zod schema and a draft-7 JSON schema for every feature', () => {
    for (const feature of AI_FEATURES) {
      expect(AI_OUTPUT_SCHEMAS[feature]).toBeDefined();
      const json = AI_OUTPUT_JSON_SCHEMAS[feature];
      expect(json.type).toBe('object');
      expect(json.additionalProperties).toBe(false);
      expect(json.$schema).toContain('draft-07');
    }
  });
  it('keeps the six checklist items with stable, unique keys', () => {
    expect(IMAGE_CHECK_ITEMS).toHaveLength(6);
    expect(new Set(IMAGE_CHECK_KEYS).size).toBe(6);
    for (const item of IMAGE_CHECK_ITEMS) expect(item.label.length).toBeGreaterThan(5);
  });
});
