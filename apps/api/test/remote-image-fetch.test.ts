import { describe, expect, it } from 'vitest';
import { fetchRemoteImage, isBlockedAddress } from '../src/services/remote-image-fetch-service';
import { createFakeNetwork, type FakeResponse } from './helpers/fake-https';

const PNG_HEAD = Buffer.from('89504e470d0a1a0a', 'hex');
const image = (extra: Partial<FakeResponse> = {}): FakeResponse => ({ headers: { 'content-type': 'image/png' }, chunks: [PNG_HEAD], ...extra });
const redirect = (location: string): FakeResponse => ({ status: 302, headers: { location } });

const DNS = {
  'cdn.shop.test': ['93.184.216.34'],
  'other.shop.test': ['2606:4700::1111'],
  'internal.test': ['10.0.0.8'],
  'mixed.test': ['93.184.216.34', '127.0.0.1'],
  'mapped.test': ['::ffff:192.168.0.10'],
  'rebind.test': ['169.254.169.254'],
};

const run = (url: string, routes: Record<string, FakeResponse>, options: { maxBytes?: number; timeoutMs?: number } = {}) => {
  const network = createFakeNetwork(DNS, routes);
  const promise = fetchRemoteImage(url, { timeoutMs: 1000, maxBytes: 1024, ...options, request: network.request, lookup: network.lookup });
  return { network, promise };
};

const FAILED = { fields: { url: 'Không tải được ảnh từ link này' } };

describe('isBlockedAddress', () => {
  it.each([
    '0.0.0.1', '10.1.2.3', '100.64.0.1', '100.127.255.255', '127.0.0.1', '169.254.169.254', '172.16.0.1', '172.31.255.255',
    '192.0.0.8', '192.0.2.1', '192.168.1.1', '198.18.0.1', '198.19.255.255', '198.51.100.7', '203.0.113.9', '224.0.0.1', '240.0.0.1', '255.255.255.255',
    '::', '::1', 'fc00::1', 'fd12:3456::1', 'fe80::1', 'ff02::1', '2001:db8::1',
    // IPv4-compatible, IPv4-translated, local-use NAT64, site-local, 6to4, discard, Teredo, ORCHID ranges
    '::7f00:1', '::127.0.0.1', '::a00:1', '::ffff:0:7f00:1', '64:ff9b:1::a00:1', 'fec0::1', '2002:7f00:1::1', '2002::1', '100::1', '2001::1', '2001:0:4136:e378:8000:63bf:3fff:fdd2', '2001:10::1', '2001:2f::1', '2001:20::1', '2001:2f:ffff::1',
    '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:10.0.0.1', '::ffff:a00:1', '::ffff:c0a8:1', 'not-an-ip',
  ])('blocks %s', (address) => {
    expect(isBlockedAddress(address)).toBe(true);
  });

  it.each(['8.8.8.8', '1.1.1.1', '93.184.216.34', '172.15.255.255', '172.32.0.1', '100.63.255.255', '198.17.255.255', '2606:4700::1111', '::ffff:8.8.8.8', '::ffff:808:808', '2001:4860:4860::8888', '2a00:1450::1'])(
    'allows %s',
    (address) => {
      expect(isBlockedAddress(address)).toBe(false);
    },
  );
});

describe('fetchRemoteImage', () => {
  it('downloads an image and sends the fetcher user agent', async () => {
    const { network, promise } = run('https://cdn.shop.test/a/b.png?x=1', { 'cdn.shop.test/a/b.png?x=1': image() });
    expect((await promise).equals(PNG_HEAD)).toBe(true);
    expect(network.userAgents).toEqual(['Under30ssImageFetcher/1.0']);
  });

  it('follows redirects (absolute and relative) and works over IPv6 hosts', async () => {
    const { promise } = run('https://cdn.shop.test/start', {
      'cdn.shop.test/start': redirect('/next'),
      'cdn.shop.test/next': redirect('https://other.shop.test/final.png'),
      'other.shop.test/final.png': image(),
    });
    expect((await promise).length).toBe(PNG_HEAD.length);
  });

  it('rejects non-https links, credentials and other ports without connecting', async () => {
    for (const url of ['http://cdn.shop.test/a.png', 'ftp://cdn.shop.test/a.png', 'file:///etc/passwd', 'not a url']) {
      const { network, promise } = run(url, {});
      await expect(promise).rejects.toMatchObject({ status: 400, fields: { url: 'Link ảnh phải là https' } });
      expect(network.connects).toEqual([]);
    }
    for (const url of ['https://user:pw@cdn.shop.test/a.png', 'https://cdn.shop.test:8443/a.png']) {
      const { network, promise } = run(url, { 'cdn.shop.test/a.png': image() });
      await expect(promise).rejects.toMatchObject(FAILED);
      expect(network.connects).toEqual([]);
    }
  });

  it.each([
    'https://127.0.0.1/a.png', 'https://10.0.0.5/a.png', 'https://192.168.1.1/a.png', 'https://169.254.169.254/latest/meta-data',
    'https://[::1]/a.png', 'https://[::ffff:127.0.0.1]/a.png', 'https://[fd00::1]/a.png', 'https://2130706433/a.png', 'https://0x7f.1/a.png',
  ])('blocks the literal address in %s before connecting', async (url) => {
    const { network, promise } = run(url, {});
    await expect(promise).rejects.toMatchObject(FAILED);
    expect(network.connects).toEqual([]);
  });

  it.each(['internal.test', 'mixed.test', 'mapped.test', 'rebind.test'])('blocks the host %s that resolves to a non-public address', async (host) => {
    const { network, promise } = run(`https://${host}/a.png`, { [`${host}/a.png`]: image() });
    await expect(promise).rejects.toMatchObject(FAILED);
    expect(network.connects).toEqual([]);
  });

  it('re-checks every redirect hop: a public host redirecting to an internal one is blocked', async () => {
    const toInternalHost = run('https://cdn.shop.test/r', { 'cdn.shop.test/r': redirect('https://internal.test/secret.png'), 'internal.test/secret.png': image() });
    await expect(toInternalHost.promise).rejects.toMatchObject(FAILED);
    expect(toInternalHost.network.connects).toEqual(['cdn.shop.test/r']);

    const toLiteral = run('https://cdn.shop.test/r', { 'cdn.shop.test/r': redirect('https://127.0.0.1/x.png') });
    await expect(toLiteral.promise).rejects.toMatchObject(FAILED);

    const toHttp = run('https://cdn.shop.test/r', { 'cdn.shop.test/r': redirect('http://cdn.shop.test/x.png') });
    await expect(toHttp.promise).rejects.toMatchObject({ fields: { url: 'Link ảnh phải là https' } });
  });

  it('destroys every redirect hop response, not just the last one', async () => {
    const { network, promise } = run('https://cdn.shop.test/0', { 'cdn.shop.test/0': redirect('/1'), 'cdn.shop.test/1': redirect('/2'), 'cdn.shop.test/2': image() });
    await promise;
    expect(network.responses).toHaveLength(3);
    expect(network.responses.slice(0, 2).map((response) => response.destroyed)).toEqual([true, true]);
  });

  it('stops after 3 redirects', async () => {
    const routes = Object.fromEntries([0, 1, 2, 3, 4].map((n) => [`cdn.shop.test/${n}`, redirect(`/${n + 1}`)]));
    routes['cdn.shop.test/5'] = image();
    await expect(run('https://cdn.shop.test/0', routes).promise).rejects.toMatchObject(FAILED);
    // Exactly 3 redirects is still fine.
    const three = { 'cdn.shop.test/0': redirect('/1'), 'cdn.shop.test/1': redirect('/2'), 'cdn.shop.test/2': redirect('/3'), 'cdn.shop.test/3': image() };
    expect((await run('https://cdn.shop.test/0', three).promise).length).toBe(PNG_HEAD.length);
  });

  it('rejects a response that is not an image', async () => {
    const html = run('https://cdn.shop.test/a', { 'cdn.shop.test/a': { headers: { 'content-type': 'text/html' }, chunks: [Buffer.from('<html>')] } });
    await expect(html.promise).rejects.toMatchObject({ fields: { url: 'Link không trỏ tới ảnh' } });
    const missing = run('https://cdn.shop.test/a', { 'cdn.shop.test/a': { chunks: [PNG_HEAD] } });
    await expect(missing.promise).rejects.toMatchObject({ fields: { url: 'Link không trỏ tới ảnh' } });
  });

  it('rejects error statuses and unreachable hosts', async () => {
    await expect(run('https://cdn.shop.test/a', { 'cdn.shop.test/a': { status: 404 } }).promise).rejects.toMatchObject(FAILED);
    await expect(run('https://nowhere.test/a', {}).promise).rejects.toMatchObject(FAILED);
  });

  it('rejects oversize images by content-length and by streamed size', async () => {
    const declared = run('https://cdn.shop.test/a', { 'cdn.shop.test/a': image({ headers: { 'content-type': 'image/png', 'content-length': '5000' } }) });
    await expect(declared.promise).rejects.toMatchObject({ fields: { url: 'Ảnh vượt dung lượng cho phép' } });
    const streamed = run('https://cdn.shop.test/a', { 'cdn.shop.test/a': image({ chunks: [Buffer.alloc(600), Buffer.alloc(600)] }) });
    await expect(streamed.promise).rejects.toMatchObject({ fields: { url: 'Ảnh vượt dung lượng cho phép' } });
    expect((await run('https://cdn.shop.test/a', { 'cdn.shop.test/a': image({ chunks: [Buffer.alloc(1024)] }) }).promise).length).toBe(1024);
  });

  it('blocks localhost through the real Node resolver and https client (no injection)', async () => {
    await expect(fetchRemoteImage('https://localhost/a.png', { timeoutMs: 2000, maxBytes: 1024 })).rejects.toMatchObject(FAILED);
  });

  it('times out when the server never answers', async () => {
    const { promise } = run('https://cdn.shop.test/a', { 'cdn.shop.test/a': { hang: true } }, { timeoutMs: 40 });
    await expect(promise).rejects.toMatchObject(FAILED);
  });
});
