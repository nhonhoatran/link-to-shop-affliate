export const TAINTED_CANVAS_MESSAGE =
  'Không xuất được PNG vì ảnh từ nguồn khác chưa cho phép dùng trên canvas (CORS). Mở admin qua địa chỉ chính thức (cùng nguồn với ảnh) rồi thử lại.';
export const EXPORT_FAILED_MESSAGE = 'Không tạo được tệp PNG. Thử lại.';

export class PosterExportError extends Error {}

/** Encodes the canvas as PNG. A tainted canvas (cross-origin image without CORS) throws a SecurityError. */
export const canvasToPngBlob = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new PosterExportError(EXPORT_FAILED_MESSAGE))), 'image/png');
    } catch (error) {
      const tainted = error instanceof DOMException && error.name === 'SecurityError';
      reject(new PosterExportError(tainted ? TAINTED_CANVAS_MESSAGE : EXPORT_FAILED_MESSAGE));
    }
  });

export const REVOKE_DELAY_MS = 10_000;

/** Starts a browser download of `blob` under `fileName`. */
export const downloadBlob = (blob: Blob, fileName: string): void => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoking at once cancels the download in some Safari/Firefox versions.
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
};
