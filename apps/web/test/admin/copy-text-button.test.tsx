import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CLIPBOARD_FAILED_MESSAGE, CopyTextButton } from '@/components/admin/copy-text-button';

const stubClipboard = (writeText: (text: string) => Promise<void>) =>
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

afterEach(() => {
  Reflect.deleteProperty(navigator, 'clipboard');
});

describe('CopyTextButton', () => {
  it('copies the text and announces it', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    stubClipboard(writeText);
    render(<CopyTextButton text="https://under30ss.vn/15" label="Sao chép link" copiedMessage="Đã sao chép link" />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Sao chép link' }));
    });
    expect(writeText).toHaveBeenCalledWith('https://under30ss.vn/15');
    expect(screen.getByRole('status')).toHaveTextContent('Đã sao chép link');
  });

  it('explains when the clipboard is not available', async () => {
    stubClipboard(() => Promise.reject(new Error('denied')));
    render(<CopyTextButton text="prompt" />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Sao chép' }));
    });
    expect(screen.getByRole('status')).toHaveTextContent(CLIPBOARD_FAILED_MESSAGE);
  });

  it('clears the result when the text changes and is disabled without text', async () => {
    stubClipboard(() => Promise.resolve());
    const { rerender } = render(<CopyTextButton text="a" />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Sao chép' }));
    });
    expect(screen.getByRole('status')).toHaveTextContent('Đã sao chép');
    rerender(<CopyTextButton text="b" />);
    expect(screen.getByRole('status')).toHaveTextContent('');
    rerender(<CopyTextButton text="" />);
    expect(screen.getByRole('button', { name: 'Sao chép' })).toBeDisabled();
  });
});
