import type { LinkCheckItemResult } from '@under30ss/shared';
import type { IncomingMessage } from 'node:http';
import type { ExternalIo } from '../lib/external-io';
import { GuardedHttpError, guardedGet, readBodyCapped, type GuardedGetOptions } from './guarded-https';

const MAX_REDIRECTS = 5;
const PROBE_TIMEOUT_MS = 8000;
const MAX_BODY_BYTES = 64 * 1024;
export const USER_AGENT = 'Under30ssLinkCheck/1.0';

const BLOCKED_BY_SHOP = 'Shop chặn kiểm tra tự động hoặc phản hồi quá chậm — cần mở link bằng tay';
const NOT_CONFIRMED = 'Không xác nhận được link còn hay mất (có thể shop chặn kiểm tra tự động) — cần mở link bằng tay';
const NOT_AN_IMAGE = 'Địa chỉ trả về trang web thay vì ảnh — không xác minh được';
const HOST_NOT_FOUND = 'Tên miền của link không tồn tại';
const failedStatus = (status: number) => `Link trả lỗi HTTP ${status}`;
const REASON_MESSAGES: Record<string, string> = {
  'not-https': 'Link (hoặc nơi chuyển hướng tới) không phải https',
  blocked: 'Link trỏ tới địa chỉ nội bộ hoặc không được phép',
  connect: 'Không kết nối được tới shop (hoặc địa chỉ nội bộ bị chặn)',
  'too-many-redirects': 'Link chuyển hướng quá nhiều lần',
  'too-large': 'Phản hồi quá lớn',
};

export type ProbeOutcome = Pick<LinkCheckItemResult, 'status' | 'httpStatus' | 'finalHost' | 'message'>;

interface Classifier {
  response(httpStatus: number, finalHost: string): ProbeOutcome;
  failure(error: unknown): ProbeOutcome;
}

/** The on-demand check: any non-2xx is an error except 403/429 and timeouts, which mean a bot was refused or stalled. */
const ON_DEMAND: Classifier = {
  response: (httpStatus, finalHost) => {
    if (httpStatus >= 200 && httpStatus < 300) return { status: 'ok', httpStatus, finalHost };
    if (httpStatus === 403 || httpStatus === 429) return { status: 'unverified', httpStatus, finalHost, message: BLOCKED_BY_SHOP };
    return { status: 'error', httpStatus, finalHost, message: failedStatus(httpStatus) };
  },
  failure: (error) => {
    if (error instanceof GuardedHttpError) {
      if (error.reason === 'timeout') return { status: 'unverified', message: BLOCKED_BY_SHOP };
      return { status: 'error', message: REASON_MESSAGES[error.reason] ?? REASON_MESSAGES.connect! };
    }
    return { status: 'error', message: REASON_MESSAGES.connect! };
  },
};

/**
 * The daily health check raises "dead" alerts, so only clear evidence is a failure: 404/410 or a host name that does not
 * exist. Bot walls show up as 403/429/5xx, resets, redirect loops or timeouts, so all of those stay unverified.
 */
const HEALTH: Classifier = {
  response: (httpStatus, finalHost) => {
    if (httpStatus >= 200 && httpStatus < 400) return { status: 'ok', httpStatus, finalHost };
    if (httpStatus === 404 || httpStatus === 410) return { status: 'error', httpStatus, finalHost, message: failedStatus(httpStatus) };
    return { status: 'unverified', httpStatus, finalHost, message: NOT_CONFIRMED };
  },
  failure: (error) =>
    error instanceof GuardedHttpError && error.reason === 'not-found' ? { status: 'error', message: HOST_NOT_FOUND } : { status: 'unverified', message: NOT_CONFIRMED },
};

const requestOptions = (accept: string, io: ExternalIo): GuardedGetOptions => ({
  timeoutMs: PROBE_TIMEOUT_MS,
  maxRedirects: MAX_REDIRECTS,
  headers: { 'User-Agent': USER_AGENT, Accept: accept },
  lookup: io.lookup,
  request: io.request,
});

const probePage = async (url: string, io: ExternalIo, classifier: Classifier): Promise<ProbeOutcome> => {
  try {
    return await guardedGet(url, requestOptions('*/*', io), async (response, finalUrl) => {
      // Only the status matters; read a little so the connection ends cleanly, ignore stream errors.
      await readBodyCapped(response, MAX_BODY_BYTES, true).catch(() => undefined);
      return classifier.response(response.statusCode ?? 0, finalUrl.hostname);
    });
  } catch (error) {
    return classifier.failure(error);
  }
};

const isHtmlAnswer = (response: IncomingMessage): boolean => String(response.headers['content-type'] ?? '').toLowerCase().startsWith('text/');

export const checkLink = (url: string, io: ExternalIo): Promise<ProbeOutcome> => probePage(url, io, ON_DEMAND);

export const checkLinkHealth = (url: string, io: ExternalIo): Promise<ProbeOutcome> => probePage(url, io, HEALTH);

/** Reads only the status line and content-type, then drops the connection: the image body is never downloaded. */
export const probeImageHealth = async (url: string, io: ExternalIo): Promise<ProbeOutcome> => {
  try {
    return await guardedGet(url, requestOptions('image/*,*/*;q=0.5', io), async (response, finalUrl) => {
      const httpStatus = response.statusCode ?? 0;
      const finalHost = finalUrl.hostname;
      const html = isHtmlAnswer(response);
      response.destroy();
      // A page answering 200 (login wall, captcha, Drive interstitial) cannot prove the image is gone or alive.
      if (httpStatus >= 200 && httpStatus < 300 && html) return { status: 'unverified', httpStatus, finalHost, message: NOT_AN_IMAGE };
      return HEALTH.response(httpStatus, finalHost);
    });
  } catch (error) {
    return HEALTH.failure(error);
  }
};
