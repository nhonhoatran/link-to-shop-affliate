import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadBlob, REVOKE_DELAY_MS } from '@/lib/poster/export-poster-png';

describe('downloadBlob', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    URL.createObjectURL = vi.fn(() => 'blob:poster');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('keeps the object URL alive until the browser has started the download', () => {
    downloadBlob(new Blob(['png']), 'poster.png');
    vi.advanceTimersByTime(1000);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(REVOKE_DELAY_MS);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:poster');
  });
});
