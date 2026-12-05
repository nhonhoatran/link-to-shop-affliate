import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runBoundedProcess } from './bounded-process';
import { isolateCodex, type CodexIsolationOptions } from './codex-isolation';

vi.mock('./bounded-process', () => ({ runBoundedProcess: vi.fn() }));
beforeEach(() => { vi.mocked(runBoundedProcess).mockReset(); });
const output = (value: unknown) => ({ exitCode: 0, stdout: JSON.stringify(value), stderr: '' });
const options = (overrides: Partial<CodexIsolationOptions> = {}): CodexIsolationOptions => ({
  executable: 'test-codex', env: { PATH: 'runtime' }, timeoutMs: 1000, maxOutputBytes: 4096, ...overrides,
});
const isolate = (overrides: Partial<CodexIsolationOptions> = {}) => isolateCodex(options(overrides), process.cwd(), new AbortController().signal);

describe('effective Codex configuration isolation', () => {
  it('disables every discovered server and verifies the effective result while retaining the selected provider profile', async () => {
    vi.mocked(runBoundedProcess).mockResolvedValueOnce(output([
      { name: 'known', enabled: true, env: { PRIVATE: 'not-exposed' } }, { name: 'new_server', enabled: true },
    ])).mockResolvedValueOnce(output([{ name: 'known', enabled: false }, { name: 'new_server', enabled: false }]));
    const result = await isolate({ profile: 'chosen-profile' });
    expect(result.args).toEqual(expect.arrayContaining(['--no-daemon', '--profile', 'chosen-profile',
      'mcp_servers.known.enabled=false', 'mcp_servers.new_server.enabled=false',
      'mcp_servers.known.required=false', 'mcp_servers.new_server.required=false', 'web_search="disabled"', 'never']));
    expect(result.args).not.toContain('--ignore-user-config');
    expect(result.args).not.toContain('--dangerously-bypass-approvals-and-sandbox');
    expect(result.env).toEqual({ PATH: 'runtime' });
    expect(JSON.stringify(result)).not.toContain('not-exposed');
    expect(vi.mocked(runBoundedProcess).mock.calls).toHaveLength(2);
    expect(result.args.filter((entry) => entry === '--disable').length).toBeGreaterThan(8);
  });
  it('always passes the full isolation flag set to both config probes', async () => {
    vi.mocked(runBoundedProcess).mockResolvedValue(output([]));
    const result = await isolate();
    expect(result.args).toEqual(expect.arrayContaining(['-a', 'never', 'project_doc_max_bytes=0', 'agents.enabled=false',
      'shell_environment_policy.inherit="none"', 'shell_environment_policy.include_only=[]']));
    for (const feature of ['shell_tool', 'plugins', 'hooks', 'image_generation', 'browser_use', 'computer_use']) {
      expect(result.args.join(' ')).toContain(`--disable ${feature}`);
    }
    const probes = vi.mocked(runBoundedProcess).mock.calls.map(([call]) => call.args);
    expect(probes).toHaveLength(2);
    for (const probe of probes) expect(probe.slice(-3)).toEqual(['mcp', 'list', '--json']);
    expect(probes[1]).toEqual(expect.arrayContaining(['-a', 'never']));
    expect(probes[0]).not.toContain('-a');
  });
  it('passes every disabled feature and the no-daemon flag to both probes, and every MCP override to the second only', async () => {
    const allFeatures = ['shell_tool', 'apps', 'plugins', 'remote_plugin', 'hooks', 'multi_agent', 'multi_agent_v2',
      'image_generation', 'view_image', 'browser_use', 'computer_use', 'in_app_browser', 'skill_search',
      'skill_mcp_dependency_install', 'workspace_dependencies'];
    vi.mocked(runBoundedProcess).mockResolvedValueOnce(output([{ name: 'alpha', enabled: true }]))
      .mockResolvedValueOnce(output([{ name: 'alpha', enabled: false }]));
    const result = await isolate();
    const [firstProbe, secondProbe] = vi.mocked(runBoundedProcess).mock.calls.map(([call]) => call.args);
    for (const probe of [firstProbe!, secondProbe!, result.args]) {
      expect(probe[0]).toBe('--no-daemon');
      for (const feature of allFeatures) expect(probe).toEqual(expect.arrayContaining(['--disable', feature]));
    }
    expect(result.args.filter((entry) => entry === '--disable')).toHaveLength(allFeatures.length);
    expect(firstProbe).not.toContain('mcp_servers.alpha.enabled=false');
    expect(secondProbe).toEqual(expect.arrayContaining(['mcp_servers.alpha.enabled=false', 'mcp_servers.alpha.required=false']));
    expect(result.args).toEqual(expect.arrayContaining(['-c', 'web_search="disabled"', '-c', 'project_doc_max_bytes=0',
      '-c', 'agents.enabled=false', '-c', 'shell_environment_policy.inherit="none"', '-c', 'shell_environment_policy.include_only=[]']));
  });
  it('fails closed when a discovered server cannot be addressed with safe override syntax', async () => {
    vi.mocked(runBoundedProcess).mockResolvedValueOnce(output([{ name: 'unsafe.name', enabled: true }]));
    await expect(isolate()).rejects.toThrow('ký tự đặc biệt');
    expect(runBoundedProcess).toHaveBeenCalledTimes(1);
  });
  it('blocks analysis when a required inherited server remains enabled or config output is malformed', async () => {
    vi.mocked(runBoundedProcess).mockResolvedValueOnce(output([{ name: 'server', enabled: true }]))
      .mockResolvedValueOnce(output([{ name: 'server', enabled: true }]));
    await expect(isolate()).rejects.toThrow('chưa tắt');
    vi.mocked(runBoundedProcess).mockResolvedValueOnce({ exitCode: 0, stdout: 'not json', stderr: '' });
    await expect(isolate()).rejects.toThrow();
  });
});
