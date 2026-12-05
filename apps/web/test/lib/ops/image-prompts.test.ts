import { describe, expect, it } from 'vitest';
import {
  buildAttachmentList,
  buildFixItemPrompt,
  buildFullBodyPrompt,
  buildHalfBodyPrompt,
  buildShoesPrompt,
  buildWhiteBackgroundPrompt,
  promptItemLine,
  type PromptItem,
} from '@/lib/ops/image-prompts';

const blazer: PromptItem = { id: 'a', name: 'Áo blazer', variant: 'Kem', promptHint: 'light cream blazer, worn open', productCode: 'P1' };
const shoes: PromptItem = { id: 'b', name: 'Giày sneaker', variant: 'Trắng xám', productCode: 'P2' };
const belt: PromptItem = { id: 'c', name: 'Thắt lưng' };

describe('promptItemLine', () => {
  it('prefers the English hint, then "name, variant", then the name', () => {
    expect(promptItemLine(blazer)).toBe('light cream blazer, worn open');
    expect(promptItemLine(shoes)).toBe('Giày sneaker, Trắng xám');
    expect(promptItemLine(belt)).toBe('Thắt lưng');
  });
});

describe('SOP prompts', () => {
  it('builds prompt 1 with the SOP sentences and one line per item', () => {
    expect(buildFullBodyPrompt([blazer, shoes], 'a rooftop at golden hour')).toBe(
      [
        'Image 1 is the model: keep his face, hairstyle and body exactly the same.',
        "Dress him in exactly the items in the other images, keeping each item's color, fabric, cut and details identical to the product photo:\n\n- light cream blazer, worn open\n- Giày sneaker, Trắng xám",
        'Scene: a rooftop at golden hour.',
        'Full-body shot, relaxed pose. All items clearly visible.',
        'Vertical 9:16, leave space above the head and below the feet, model centered.',
        'Photorealistic, 35mm film look. No text, no logos, no watermark.',
      ].join('\n\n'),
    );
  });

  it('keeps a visible placeholder while an input is empty', () => {
    expect(buildFullBodyPrompt([], '')).toContain('Scene: […].');
    expect(buildHalfBodyPrompt('  ')).toContain('[…] in sharp focus');
    expect(buildShoesPrompt('')).toContain('Focus on […].');
  });

  it('builds prompts 2 and 3', () => {
    expect(buildHalfBodyPrompt('The belt buckle')).toBe(
      'Use the attached approved photo as reference: same model, same outfit, same location, lighting and film look.\n\nNew shot: half-body close-up from the waist up, head turned slightly to the side. The belt buckle in sharp focus, background softly blurred.\n\nVertical 9:16, photorealistic. No text, no logos, no watermark.',
    );
    expect(buildShoesPrompt('the sneakers')).toBe(
      'Use the attached approved photo as reference: same model, same outfit, same location and lighting.\n\nNew shot: low angle at knee height, mid-step. Focus on the sneakers. Face cropped out.\n\nVertical 9:16, photorealistic. No text, no logos, no watermark.',
    );
  });

  it('builds the fix-one-item and white-background prompts', () => {
    expect(buildFixItemPrompt(shoes, 'white mesh, grey suede overlays, chunky sole')).toBe(
      'Change ONLY the Giày sneaker, Trắng xám to match the attached product photo exactly: white mesh, grey suede overlays, chunky sole.\n\nKeep everything else identical (face, pose, other clothes, lighting, background).',
    );
    expect(buildWhiteBackgroundPrompt(blazer)).toBe(
      'Extract only the light cream blazer, worn open from the attached photo as a clean product photo on a pure white background.\n\nKeep the exact color, shape and details. No model, no text.',
    );
    expect(buildFixItemPrompt(undefined, '')).toContain('[…]');
    expect(buildWhiteBackgroundPrompt(undefined)).toContain('[…]');
  });
});

describe('buildAttachmentList', () => {
  it('lists the model photo, one approved photo and the shop photo of every item with its code and variant', () => {
    expect(buildAttachmentList([blazer, belt])).toEqual([
      'Ảnh người mẫu gốc: nguoi-mau-goc.png',
      'Một ảnh đã duyệt có phong cách gần nhất',
      'Ảnh shop của Áo blazer (P1, Kem), đúng màu đã chọn trong bảng mapping',
      'Ảnh shop của Thắt lưng, đúng màu đã chọn trong bảng mapping',
    ]);
  });
});

describe('per-item line overrides', () => {
  const shirt: PromptItem = { id: 'a', name: 'Áo sơ mi', variant: 'Trắng' };
  const shoes: PromptItem = { id: 'b', name: 'Giày', promptHint: 'white sneakers' };

  it('uses a non-blank override in every prompt that names the item', () => {
    const lines = { a: 'crisp white oxford shirt', b: '   ' };
    expect(promptItemLine(shirt, lines)).toBe('crisp white oxford shirt');
    expect(promptItemLine(shoes, lines)).toBe('white sneakers');
    expect(buildFullBodyPrompt([shirt, shoes], 'street', lines)).toContain('- crisp white oxford shirt\n- white sneakers');
    expect(buildFixItemPrompt(shirt, 'x', lines)).toContain('Change ONLY the crisp white oxford shirt');
    expect(buildWhiteBackgroundPrompt(shirt, lines)).toContain('Extract only the crisp white oxford shirt');
  });

  it('gives the same text as before when no override is passed', () => {
    expect(buildFullBodyPrompt([shirt, shoes], 'street', {})).toBe(buildFullBodyPrompt([shirt, shoes], 'street'));
  });
});
