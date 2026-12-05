const MIN_SECRET_LENGTH = 8;
const MAX_REDACTED_LENGTH = 2000;

export const redactRuntimeError = (value: string, secrets: readonly string[] = []): string => {
  const exact = secrets.filter((secret) => secret.length >= MIN_SECRET_LENGTH).sort((a, b) => b.length - a.length);
  return exact.reduce((text, secret) => text.replaceAll(secret, '[REDACTED]'), value)
    .replace(/\bu30_import_[A-Za-z0-9_-]{16,}/g, '[REDACTED]')
    .replace(/\b(?:sk|rk|sess|imp|uit)_[A-Za-z0-9_-]{8,}/g, '[REDACTED]')
    .replace(/\b(?:sk|rk|sess)-[A-Za-z0-9_-]{8,}/g, '[REDACTED]')
    .replace(/Bearer\s+[^\s"',;]+/gi, 'Bearer [REDACTED]')
    .replace(/((?:api[_-]?key|access[_-]?token|refresh[_-]?token|authorization)\s*[=:]\s*)[^\s,}]+/gi, '$1[REDACTED]')
    .slice(0, MAX_REDACTED_LENGTH);
};
