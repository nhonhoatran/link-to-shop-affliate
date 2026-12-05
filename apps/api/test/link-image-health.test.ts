import { DEFAULT_SHEET_SYNC_SETTINGS, type AlertType } from '@under30ss/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LinkHealthModel } from '../src/models/link-health-model';
import { OpsAlertModel } from '../src/models/ops-alert-model';
import { OutfitModel } from '../src/models/outfit-model';
import { ProductModel } from '../src/models/product-model';
import { RunAbortedError } from '../src/services/automation/job-lease-service';
import { runLinkImageHealthCheck } from '../src/services/daily/link-image-health-service';
import { checkLinkHealth, probeImageHealth } from '../src/services/url-probe-service';
import { createFakeNetwork, type FakeNetwork, type FakeResponse } from './helpers/fake-https';
import { seedOutfit } from './helpers/product-fixtures';
import { startTestApp, type TestApp } from './helpers/test-app';

const settings = { ...DEFAULT_SHEET_SYNC_SETTINGS, healthCheckDelayMs: 1500, deadAfterFailedDays: 2 };
const TZ = 'Asia/Ho_Chi_Minh';
const DNS = { 'shop.test': ['93.184.216.34'], 'cdn.test': ['93.184.216.35'], 'drive.test': ['93.184.216.36'] };
const image: FakeResponse = { status: 200, headers: { 'content-type': 'image/jpeg' }, chunks: [Buffer.from('x')] };
const status = (code: number): FakeResponse => ({ status: code });
const day = (n: number) => new Date(Date.UTC(2026, 11, 5 + n, 1, 0, 0));

let testApp: TestApp;
let network: FakeNetwork;
let routes: Record<string, FakeResponse>;
let sleeps: number[];

beforeAll(async () => {
  testApp = await startTestApp();
  await Promise.all([OpsAlertModel.init(), LinkHealthModel.init()]);
});
afterAll(async () => {
  await testApp.stop();
});
beforeEach(async () => {
  await Promise.all([LinkHealthModel.deleteMany({}), OpsAlertModel.deleteMany({}), OutfitModel.deleteMany({}), ProductModel.deleteMany({})]);
  routes = {};
  sleeps = [];
  network = createFakeNetwork(DNS, routes);
});

const check = (dayIndex: number, extra: { renew?: () => Promise<void> } = {}) =>
  runLinkImageHealthCheck(settings, {
    io: { lookup: network.lookup, request: network.request },
    sleep: async (ms) => void sleeps.push(ms),
    now: day(dayIndex),
    timeZone: TZ,
    ...extra,
  });
const seed = async () => {
  await ProductModel.create({ code: 'P1', name: 'Áo một', affiliateUrl: 'https://shop.test/p1', imageUrl: 'https://cdn.test/p1.jpg' });
  await ProductModel.create({ code: 'P2', name: 'Áo hai', affiliateUrl: 'https://shop.test/p2' });
  await ProductModel.create({ code: 'LONE', name: 'Không trong outfit', affiliateUrl: 'https://shop.test/lone' });
  await seedOutfit('look-a', [{ productCode: 'P1' }, { productCode: 'P2' }], { status: 'published', number: 1 });
};
const alerts = (type: AlertType) => OpsAlertModel.find({ type, resolvedAt: null }).sort({ 'subject.key': 1 }).lean();

describe('health probe classification', () => {
  const io = () => ({ lookup: network.lookup, request: network.request });
  const redirect = (location: string): FakeResponse => ({ status: 302, headers: { location } });

  it('calls only 404, 410 and an unknown host a failure; bot walls and network trouble stay unverified', async () => {
    for (let n = 0; n < 6; n += 1) routes[`shop.test/loop${n}`] = redirect(`/loop${n + 1}`);
    Object.assign(routes, { 'shop.test/gone': status(404), 'shop.test/removed': status(410), 'shop.test/challenge': status(503), 'shop.test/reset': { errorCode: 'ECONNRESET' } });
    const probe = async (path: string) => (await checkLinkHealth(`https://${path}`, io())).status;

    expect(await probe('shop.test/gone')).toBe('error');
    expect(await probe('shop.test/removed')).toBe('error');
    expect(await probe('missing.test/x')).toBe('error');
    expect(await probe('shop.test/challenge')).toBe('unverified');
    expect(await probe('shop.test/reset')).toBe('unverified');
    expect(await probe('shop.test/loop0')).toBe('unverified');
    expect((await checkLinkHealth('https://shop.test/challenge', io())).httpStatus).toBe(503);
    expect((await probeImageHealth('https://shop.test/challenge', io())).status).toBe('unverified');
    expect((await probeImageHealth('https://shop.test/gone', io())).status).toBe('error');
  });
});

describe('link and image health', () => {
  it('probes only products used by an outfit, one at a time with the configured pause', async () => {
    await seed();
    Object.assign(routes, { 'shop.test/p1': status(200), 'shop.test/p2': status(200), 'cdn.test/p1.jpg': image });
    const summary = await check(0);

    expect(summary).toEqual({ checked: 3, unverified: 0, dead: 0 });
    expect(network.connects).toEqual(['shop.test/p1', 'cdn.test/p1.jpg', 'shop.test/p2']);
    expect(sleeps).toEqual([1500, 1500]);
    expect(await LinkHealthModel.countDocuments({})).toBe(3);
  });

  it('skips products that only sit in an outfit as hidden items', async () => {
    await ProductModel.create({ code: 'HID', name: 'Món ẩn', affiliateUrl: 'https://shop.test/hid' });
    await seedOutfit('look-h', [{ productCode: 'HID', hidden: true }], { status: 'published', number: 2 });
    await check(0);
    expect(network.connects).toEqual([]);
  });

  it('never calls a blocked link dead, however many days it stays blocked', async () => {
    await seed();
    Object.assign(routes, { 'shop.test/p1': status(403), 'shop.test/p2': status(429), 'cdn.test/p1.jpg': image });
    for (const n of [0, 1, 2, 3]) expect((await check(n)).unverified).toBe(2);
    expect(await OpsAlertModel.countDocuments({})).toBe(0);
    expect((await LinkHealthModel.findOne({ url: 'https://shop.test/p1' }).lean())?.consecutiveFailedDays).toBe(0);
  });

  it('flags an affiliate link as dead after consecutive failing days, critical inside a published outfit', async () => {
    await seed();
    Object.assign(routes, { 'shop.test/p1': status(200), 'shop.test/p2': status(404), 'cdn.test/p1.jpg': image });
    await check(0);
    expect(await alerts('link-affiliate-dead')).toHaveLength(0);

    await check(1);
    const dead = await alerts('link-affiliate-dead');
    expect(dead.map((alert) => [alert.subject.key, alert.severity])).toEqual([['P2', 'critical']]);
    expect(JSON.stringify(dead[0])).not.toContain('shop.test');
  });

  it('counts a day once: rerunning the check the same day does not push a link toward dead', async () => {
    await seed();
    Object.assign(routes, { 'shop.test/p1': status(200), 'shop.test/p2': status(404), 'cdn.test/p1.jpg': image });
    await check(0);
    await check(0);
    await check(0);
    expect((await LinkHealthModel.findOne({ url: 'https://shop.test/p2' }).lean())?.consecutiveFailedDays).toBe(1);
    expect(await alerts('link-affiliate-dead')).toHaveLength(0);
  });

  it('still counts the day once when a blocked probe falls between two errors that day', async () => {
    await seed();
    Object.assign(routes, { 'shop.test/p1': status(200), 'shop.test/p2': status(404), 'cdn.test/p1.jpg': image });
    await check(0);
    routes['shop.test/p2'] = status(429);
    await check(0);
    routes['shop.test/p2'] = status(404);
    await check(0);
    expect((await LinkHealthModel.findOne({ url: 'https://shop.test/p2' }).lean())?.consecutiveFailedDays).toBe(1);
    expect(await alerts('link-affiliate-dead')).toHaveLength(0);
    await check(1);
    expect(await alerts('link-affiliate-dead')).toHaveLength(1);
  });

  it('closes the alert once the link answers again and resets the count', async () => {
    await seed();
    Object.assign(routes, { 'shop.test/p1': status(200), 'shop.test/p2': status(404), 'cdn.test/p1.jpg': image });
    await check(0);
    await check(1);
    routes['shop.test/p2'] = status(200);
    await check(2);
    expect(await alerts('link-affiliate-dead')).toHaveLength(0);
    expect((await LinkHealthModel.findOne({ url: 'https://shop.test/p2' }).lean())?.consecutiveFailedDays).toBe(0);
  });

  it('rates product images as info and sheet model images as warning', async () => {
    await seed();
    const outfit = await OutfitModel.findOne({ slug: 'look-a' });
    await OutfitModel.updateOne({ _id: outfit!._id }, { $set: { sheetSource: { key: 'sheet:outfit:1', lastSeenAt: day(0), modelImage: { url: 'https://drive.test/uc?id=abc', key: 'k' }, items: [] } } });
    Object.assign(routes, { 'shop.test/p1': status(200), 'shop.test/p2': status(200), 'cdn.test/p1.jpg': status(404), 'drive.test/uc?id=abc': status(404) });
    await check(0);
    await check(1);

    expect((await alerts('link-product-image-dead')).map((alert) => [alert.subject.key, alert.severity])).toEqual([['P1', 'info']]);
    const model = await alerts('link-source-image-dead');
    expect(model.map((alert) => [alert.subject.kind, alert.severity])).toEqual([['outfit', 'warning']]);
    expect(JSON.stringify(model[0])).not.toContain('abc');
  });

  it('treats an HTML answer for an image as unverified, not dead', async () => {
    await seed();
    Object.assign(routes, { 'shop.test/p1': status(200), 'shop.test/p2': status(200), 'cdn.test/p1.jpg': { status: 200, headers: { 'content-type': 'text/html' } } });
    await check(0);
    await check(1);
    expect(await OpsAlertModel.countDocuments({})).toBe(0);
  });

  it('leaves existing alerts untouched when the check is aborted', async () => {
    await seed();
    Object.assign(routes, { 'shop.test/p1': status(200), 'shop.test/p2': status(404), 'cdn.test/p1.jpg': image });
    await check(0);
    await check(1);
    expect(await alerts('link-affiliate-dead')).toHaveLength(1);

    routes['shop.test/p2'] = status(200);
    let calls = 0;
    const renew = async () => {
      calls += 1;
      if (calls > 1) throw new RunAbortedError('stop');
    };
    await expect(check(2, { renew })).rejects.toBeInstanceOf(RunAbortedError);
    expect(await alerts('link-affiliate-dead')).toHaveLength(1);
  });
});
