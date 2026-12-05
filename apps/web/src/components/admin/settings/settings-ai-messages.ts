import type { z } from 'zod';

type Issue = z.core.$ZodIssue;

/** Settings › AI field messages; the shared fallbacks mention Google or character counts, which would mislead here. */
export const aiIssueMessage = (issue: Issue): string | undefined => {
  const [root, group, field, sub] = issue.path.map(String);
  if (root !== 'ai') return undefined;
  if (group === 'provider') {
    if (field === 'baseUrl') return 'Nhập link bắt đầu bằng https://, không kèm tài khoản, tham số hay ký tự lạ';
    if (field === 'model') return 'Model chỉ gồm chữ, số và các ký tự . _ : / -';
    if (field === 'apiKey') return 'API key không hợp lệ: copy lại nguyên key, không có khoảng trắng';
  }
  if (group === 'limits') {
    if (issue.code === 'too_small') return `Nhập số nguyên từ ${String(issue.minimum)} trở lên`;
    if (issue.code === 'too_big') return `Nhập số nguyên tối đa ${String(issue.maximum)}`;
    return 'Nhập số nguyên';
  }
  if (group === 'features' && sub === 'prompt' && issue.code === 'too_big') return `Prompt tối đa ${String(issue.maximum)} ký tự`;
  return undefined;
};
