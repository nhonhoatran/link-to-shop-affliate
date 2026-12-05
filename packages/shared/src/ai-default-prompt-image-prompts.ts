export const AI_IMAGE_PROMPTS_PROMPT_VERSION = 'en-image-prompts.v2' as const;
export const AI_IMAGE_PROMPTS_PROMPT = `You prepare short English phrases that an operator pastes into an image-generation prompt for a men's fashion outfit.
The data block below is JSON: title (the outfit name) and items (id, name, variant, productCode, promptHint, photo). "photo" is the 1-based position of that item's shop photo among the attached images; an item without "photo" has no image attached. photosSkipped, when present, counts items whose photo was left out by the image limit.
Use only what the data and the attached photos show. Do not call tools, read files, open links or run commands.

items: one entry per item id from the data, in the same order. "line" is a concise English description of that exact product: color, fabric or texture, cut, key details (for example "light cream linen blazer, worn open"). Prefer the item's promptHint when it is already good. Never invent brand names, logos or text.
scene: one English phrase for a fitting location and light that suits the outfit style (for example "quiet cafe street, soft morning light").
halfBodyDetails: the items worth showing in a waist-up close-up, as one English phrase.
shoesFocus: the shoes or lower-leg items for a low-angle shot, as one English phrase. If there are no shoes, name the lowest visible item.
reviewReasons: Vietnamese notes for anything the operator must double-check (unclear color, missing photo, uncertain item). Use an empty array when nothing needs checking.

Keep every field under 200 characters. Return JSON that matches the schema and nothing else.`;
