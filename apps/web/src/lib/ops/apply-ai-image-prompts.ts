import { aiImagePromptsOutputSchema } from '@under30ss/shared';
import type { PromptLineOverrides } from './image-prompts';

/** The free-text inputs of the prompts panel that AI can fill. */
export interface PromptInputs {
  scene: string;
  details: string;
  focus: string;
  lines: PromptLineOverrides;
}

export interface AiPromptsDraft {
  /** Only what the AI actually wrote; an empty answer never blanks an input. */
  inputs: Partial<Omit<PromptInputs, 'lines'>>;
  lines: Record<string, string>;
  reviewReasons: string[];
}

/** Turns a finished image-prompts job into panel inputs for the items on the page; null when the result is not that draft. */
export const toAiPromptsDraft = (result: unknown, itemIds: readonly string[]): AiPromptsDraft | null => {
  const parsed = aiImagePromptsOutputSchema.safeParse(result);
  if (!parsed.success) return null;
  const { scene, halfBodyDetails, shoesFocus, items, reviewReasons } = parsed.data;
  const inputs: AiPromptsDraft['inputs'] = {};
  if (scene.trim()) inputs.scene = scene.trim();
  if (halfBodyDetails.trim()) inputs.details = halfBodyDetails.trim();
  if (shoesFocus.trim()) inputs.focus = shoesFocus.trim();
  const shown = new Set(itemIds);
  const lines = Object.fromEntries(items.filter((item) => shown.has(item.itemId) && item.line.trim()).map((item) => [item.itemId, item.line.trim()]));
  return { inputs, lines, reviewReasons };
};

/** True when an input or an item line already has text the draft would replace. */
export const hasPromptsToReplace = ({ scene, details, focus, lines }: PromptInputs): boolean =>
  [scene, details, focus, ...Object.values(lines)].some((value) => value.trim() !== '');
