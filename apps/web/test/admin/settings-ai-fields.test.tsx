import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AI_DEFAULT_PROMPTS, DEFAULT_AI_LIMITS } from '@under30ss/shared';
import { SettingsForm } from '@/components/admin/settings-form';
import { jsonResponse } from './admin-outfit-fixture';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/admin' }));

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const KEY = 'sk-test-0123456789-abcdWXYZ';
const base = { siteName: 'Shop', seoTitle: 'Shop title', seoDescription: '' };
const withKey = { ...base, ai: { provider: { apiKeyHint: 'WXYZ' } } };

const sentAi = () => JSON.parse(fetchMock.mock.calls[0]![1].body as string).ai as { provider: unknown; limits: unknown; features: Record<string, Record<string, unknown>> };
const panel = (name: string) => within(screen.getByRole('region', { name }));

describe('Settings › AI', () => {
  it('shows only the last characters of a saved key and never the key itself', () => {
    const { container } = render(<SettingsForm initial={withKey} initialTab="ai" />);
    expect(screen.getByLabelText('API key máy chủ AI')).toHaveValue('');
    expect(screen.getByLabelText('API key máy chủ AI')).toHaveAttribute('placeholder', '…WXYZ');
    expect(screen.getByText(/Đang dùng key kết thúc bằng …WXYZ/)).toBeInTheDocument();
    expect(container.innerHTML).not.toContain(KEY);
  });

  it('sends a typed key once, then clears the field and shows the new hint', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({ ...base, ai: { provider: { apiKeyHint: 'WXYZ' } } }));
    render(<SettingsForm initial={base} initialTab="ai" />);

    await user.type(screen.getByLabelText('API key máy chủ AI'), KEY);
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentAi().provider).toEqual({ apiKey: KEY });
    await waitFor(() => expect(screen.getByLabelText('API key máy chủ AI')).toHaveValue(''));
    expect(screen.getByText(/Đang dùng key kết thúc bằng …WXYZ/)).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain(KEY);
  });

  it('keeps a saved key by omitting it, and sends null only after the delete toggle', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async () => jsonResponse(withKey));
    render(<SettingsForm initial={withKey} initialTab="ai" />);

    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentAi().provider).toEqual({});

    fetchMock.mockClear();
    await user.click(screen.getByRole('button', { name: 'Xoá key đã lưu' }));
    expect(screen.getByLabelText('API key máy chủ AI')).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentAi().provider).toEqual({ apiKey: null });
  });

  it('pre-fills each prompt with its default and leaves defaults out of the request', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(base));
    render(<SettingsForm initial={base} initialTab="ai" />);

    expect(screen.getByLabelText('Prompt (Viết nội dung outfit)')).toHaveValue(AI_DEFAULT_PROMPTS.content.text);
    expect(panel('Viết nội dung outfit').getByText('Đang dùng prompt mặc định.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentAi().features).toEqual({
      content: { enabled: true },
      imagePrompts: { enabled: true, includeItemImages: true },
      imageCheck: { enabled: true },
      posterImport: { enabled: true },
    });
    expect(sentAi().limits).toEqual({});
  });

  it('sends an edited prompt, marks it custom, and restore default brings the default text back', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(base));
    render(<SettingsForm initial={base} initialTab="ai" />);
    const prompt = screen.getByLabelText('Prompt (Kiểm tra ảnh)');

    await user.clear(prompt);
    await user.type(prompt, 'Kiểm thật kỹ');
    expect(panel('Kiểm tra ảnh').getByText('Đang dùng prompt tự viết.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentAi().features.imageCheck).toEqual({ enabled: true, prompt: 'Kiểm thật kỹ' });

    await user.click(panel('Kiểm tra ảnh').getByRole('button', { name: /Khôi phục mặc định/ }));
    expect(prompt).toHaveValue(AI_DEFAULT_PROMPTS.imageCheck.text);
    expect(panel('Kiểm tra ảnh').getByRole('button', { name: /Khôi phục mặc định/ })).toBeDisabled();
  });

  it('offers include-item-images only for the image prompts feature and sends every limit as a number', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(base));
    render(<SettingsForm initial={base} initialTab="ai" />);

    expect(screen.getAllByLabelText('Gửi kèm ảnh món')).toHaveLength(1);
    await user.click(screen.getByLabelText('Gửi kèm ảnh món'));
    for (const key of Object.keys(DEFAULT_AI_LIMITS)) {
      expect(document.getElementById(`settings-ai-limit-${key}`)).not.toBeNull();
    }
    await user.type(document.getElementById('settings-ai-limit-jobsPageSize')!, '40');
    await user.type(document.getElementById('settings-ai-limit-minFreeMemoryMb')!, '900');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentAi().limits).toEqual({ jobsPageSize: 40, minFreeMemoryMb: 900 });
    expect(sentAi().features.imagePrompts?.includeItemImages).toBe(false);
  });

  it('opens the AI tab and focuses the field when validation fails', async () => {
    const user = userEvent.setup();
    render(<SettingsForm initial={base} initialTab="general" />);

    await user.click(screen.getByRole('tab', { name: 'AI' }));
    await user.type(screen.getByLabelText('Link máy chủ AI'), 'http://insecure.example.com');
    await user.click(screen.getByRole('tab', { name: 'Chung' }));
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    expect(await screen.findByText(/Nhập link bắt đầu bằng https:\/\//)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /AI/ })).toHaveAttribute('aria-selected', 'true');
    await waitFor(() => expect(screen.getByLabelText('Link máy chủ AI')).toHaveFocus());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows a prompt error returned by the server on that prompt field', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      jsonResponse({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ', fields: { 'ai.features.content.prompt': 'Prompt không được chứa API key' } } }, 400),
    );
    render(<SettingsForm initial={base} initialTab="general" />);

    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    expect(await screen.findByText('Prompt không được chứa API key')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Prompt (Viết nội dung outfit)')).toHaveFocus());
  });

  it('blocks a limit outside its range with a message on that field and sends nothing', async () => {
    const user = userEvent.setup();
    render(<SettingsForm initial={base} initialTab="ai" />);

    await user.type(document.getElementById('settings-ai-limit-jobsPageSize')!, '4');
    await user.type(document.getElementById('settings-ai-limit-minFreeMemoryMb')!, '2049');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    expect(await screen.findByText('Nhập số nguyên từ 5 trở lên')).toBeInTheDocument();
    expect(screen.getByText('Nhập số nguyên tối đa 2048')).toBeInTheDocument();
    // Focus goes to the first invalid field in form order: minFreeMemoryMb sits above jobsPageSize.
    await waitFor(() => expect(document.getElementById('settings-ai-limit-minFreeMemoryMb')).toHaveFocus());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reads Vietnamese thousands separators and blocks text that is not a whole number', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(base));
    render(<SettingsForm initial={base} initialTab="ai" />);

    await user.type(document.getElementById('settings-ai-limit-imageMaxEdge')!, '1.600');
    await user.type(document.getElementById('settings-ai-limit-jobsPageSize')!, '1,5');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    expect(await screen.findByText('Nhập số nguyên')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.clear(document.getElementById('settings-ai-limit-jobsPageSize')!);
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentAi().limits).toEqual({ imageMaxEdge: 1600 });
  });
});
