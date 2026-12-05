export const PROVIDER_KEY_ENV = 'U30_AI_API_KEY';

/** TOML basic string: backslash, quote and every control character are escaped. */
export const tomlString = (value: string): string => {
  const escaped = value.replace(/[\\"\p{Cc}]/gu, (char) => {
    if (char === '\\') return '\\\\';
    if (char === '"') return '\\"';
    if (char === '\n') return '\\n';
    if (char === '\r') return '\\r';
    if (char === '\t') return '\\t';
    return `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`;
  });
  return `"${escaped}"`;
};

/** The API key is deliberately absent: Codex reads it from the env var named by env_key. */
export const buildCodexConfigToml = (provider: { baseUrl: string; model: string }): string => [
  `model = ${tomlString(provider.model)}`,
  'model_provider = "u30"',
  '',
  '[model_providers.u30]',
  'name = "under30ss-ai"',
  `base_url = ${tomlString(provider.baseUrl)}`,
  'wire_api = "responses"',
  `env_key = ${tomlString(PROVIDER_KEY_ENV)}`,
  '',
].join('\n');
