import { DEFAULT_PRODUCT_IMAGE_SETTINGS, PRODUCT_IMAGE_API_PATHS, type ProductImageRunDto } from '@under30ss/shared';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { JobLeaseModel } from '../src/models/job-lease-model';
import { ProductImageRunModel } from '../src/models/product-image-run-model';
import { SettingsModel } from '../src/models/settings-model';
import { drainActiveWork, markStopping, resetStopping } from '../src/services/automation/automation-lifecycle';
import { isSamePicture, toJpeg } from '../src/services/product-images/product-image-jpeg';
import { isAllowedHost } from '../src/services/product-images/product-image-rows';
import { adminApiWithIo } from './helpers/app-with-io';
import { CLIENT_ID, CLIENT_SECRET, createFakeGoogleDrive, FOLDER_ID, type FakeGoogleDrive } from './helpers/fake-google-drive';
import { storeSettings } from './helpers/sheet-sync-test-kit';
import { startTestApp, type TestApp } from './helpers/test-app';

let testApp: TestApp;
let google: FakeGoogleDrive;
let api: Awaited<ReturnType<typeof adminApiWithIo>>;
let picture: Buffer;
let otherPicture: Buffer;

/** Left half one colour, right half another, so two pictures differ in content and not only in bytes. */
const makePicture = (left: string, right: string, size = 64): Promise<Buffer> =>
  sharp({ create: { width: size, height: size, channels: 3, background: left } })
    .composite([{ input: { create: { width: size / 2, height: size, channels: 3, background: right } }, left: size / 2, top: 0 }])
    .png()
    .toBuffer();

const connect = async (): Promise<void> => {
  const { body } = await api.post(PRODUCT_IMAGE_API_PATHS.driveConnect, { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET });
  const state = new URL(body.url).searchParams.get('state')!;
  await api.get(`${PRODUCT_IMAGE_API_PATHS.driveCallback}?${new URLSearchParams({ state, code: 'c', picked_file_ids: FOLDER_ID })}`);
};
const latest = async (): Promise<ProductImageRunDto> => (await api.get(PRODUCT_IMAGE_API_PATHS.latestRun)).body.run;
const runOnce = async (): Promise<ProductImageRunDto> => {
  expect((await api.post(PRODUCT_IMAGE_API_PATHS.runs)).status).toBe(202);
  await drainActiveWork();
  return latest();
};
const statuses = (run: ProductImageRunDto) => Object.fromEntries(run.results.map(({ code, status }) => [code, status]));
const messageOf = (run: ProductImageRunDto, code: string) => run.results.find((result) => result.code === code)?.message;

beforeAll(async () => {
  testApp = await startTestApp();
  await JobLeaseModel.init();
  picture = await makePicture('#ff0000', '#0000ff');
  otherPicture = await makePicture('#00ff00', '#ffffff');
});
afterAll(async () => {
  await drainActiveWork();
  await testApp.stop();
});
beforeEach(async () => {
  resetStopping();
  await Promise.all([ProductImageRunModel.deleteMany({}), JobLeaseModel.deleteMany({}), storeSettings(null)]);
  google = createFakeGoogleDrive();
  api = await adminApiWithIo(testApp, google.io);
  await connect();
});

describe('picture helpers', () => {
  it('keeps JPEG bytes and turns other formats into JPEG', async () => {
    const jpeg = await sharp(picture).jpeg().toBuffer();
    expect((await toJpeg(jpeg, 95)).equals(jpeg)).toBe(true);
    expect((await sharp(await toJpeg(await sharp(picture).webp().toBuffer(), 95)).metadata()).format).toBe('jpeg');
    await expect(toJpeg(Buffer.from('<html>'), 95)).rejects.toThrow();
  });

  it('sees one picture through different encoders, and tells other pictures and sizes apart', async () => {
    const [high, low] = await Promise.all([95, 80].map((quality) => sharp(picture).jpeg({ quality }).toBuffer()));
    expect(high!.equals(low!)).toBe(false);
    expect(await isSamePicture(high!, low!)).toBe(true);
    expect(await isSamePicture(high!, otherPicture)).toBe(false);
    expect(await isSamePicture(high!, await makePicture('#ff0000', '#0000ff', 32))).toBe(false);
  });

  it.each([
    ['another colour', { width: 400, height: 400, background: '#141d3d' }],
    ['a small logo', { width: 64, height: 64, background: '#ffffff' }],
  ])('tells the same shirt with %s apart', async (_name, patch) => {
    const layer = (width: number, height: number, background: string) => ({ input: { create: { width, height, channels: 3 as const, background } } });
    const shirt = sharp({ create: { width: 800, height: 800, channels: 3, background: '#ffffff' } });
    const plain = await shirt.clone().composite([layer(400, 400, '#141414')]).jpeg().toBuffer();
    const changed = await shirt.clone().composite([layer(400, 400, '#141414'), layer(patch.width, patch.height, patch.background)]).jpeg().toBuffer();
    expect(await isSamePicture(plain, await sharp(plain).webp({ quality: 80 }).toBuffer())).toBe(true);
    expect(await isSamePicture(plain, changed)).toBe(false);
  });

  it('matches hosts exactly or by subdomain, never by suffix alone', () => {
    const allowed = DEFAULT_PRODUCT_IMAGE_SETTINGS.allowedHosts;
    expect(isAllowedHost('https://p16.ibyteimg.com/a', allowed)).toBe(true);
    expect(isAllowedHost('https://media.routine.vn/a', allowed)).toBe(true);
    expect(isAllowedHost('https://evilibyteimg.com/a', allowed)).toBe(false);
    expect(isAllowedHost('https://media.routine.vn.evil.com/a', allowed)).toBe(false);
  });
});

describe('product image run', () => {
  it('uploads the missing images as JPG named by product code, and nothing on the second run', async () => {
    google.setProducts([
      ['P01', google.shopImage('https://p16.ibyteimg.com/1.webp', await sharp(picture).webp().toBuffer())],
      ['P02', google.shopImage('https://media.routine.vn/2.jpg', await sharp(otherPicture).jpeg().toBuffer())],
    ]);
    const first = await runOnce();
    expect(first).toMatchObject({ status: 'ok', total: 2, done: 2, counts: { uploaded: 2 } });
    expect(first.folder).toEqual({ name: 'Ảnh sản phẩm', url: `https://drive.google.com/drive/folders/${FOLDER_ID}` });
    expect(first.startedBy).toMatch(/@example\.com$/);
    expect(first.results[0]!.url).toMatch(/^https:\/\/drive\.google\.com\/file\/d\//);
    expect(google.files.map(({ name }) => name).sort()).toEqual(['P01.jpg', 'P02.jpg']);
    for (const { data } of google.files) expect((await sharp(data).metadata()).format).toBe('jpeg');

    const second = await runOnce();
    expect(second).toMatchObject({ status: 'ok', counts: { uploaded: 0, exists: 2 } });
    expect(google.state.uploads).toBe(2);
  });

  it('accepts an older file with the same picture and reports a different one without touching it', async () => {
    google.addFile('P01.jpg', await sharp(picture).jpeg({ quality: 80 }).toBuffer());
    google.addFile('P02.jpg', await sharp(otherPicture).jpeg().toBuffer());
    google.addFile('P03.jpg', picture);
    google.addFile('P03.jpg', otherPicture);
    google.addFile('P04.jpg', Buffer.from('not an image'));
    const cell = google.shopImage('https://media.routine.vn/a.webp', await sharp(picture).webp().toBuffer());
    google.setProducts(['P01', 'P02', 'P03', 'P04'].map((code) => [code, cell]));
    const run = await runOnce();
    expect(run.status).toBe('partial');
    expect(statuses(run)).toEqual({ P01: 'exists', P02: 'conflict', P03: 'check', P04: 'conflict' });
    expect(messageOf(run, 'P03')).toContain('2 file cùng tên');
    expect(google.state.uploads).toBe(0);
  });

  it('fails only the rows that cannot be used and lists them first', async () => {
    const good = google.shopImage('https://media.routine.vn/ok.jpg', await sharp(picture).jpeg().toBuffer());
    google.setProducts([
      ['P01', good],
      ['P02', ''],
      ['P03', 'chưa có'],
      ['P04', '=IMAGE("https://evil.example.com/a.jpg")'],
      ['P05', google.shopImage('https://media.routine.vn/broken.jpg', Buffer.from('nope'))],
      ['P06', google.redirect('https://media.routine.vn/moved.jpg', 'https://drive.google.com/uc?export=download&id=x')],
      ['../P07', good],
      ['P08', good],
      ['P08', good],
    ]);
    const run = await runOnce();
    expect(run).toMatchObject({ status: 'partial', total: 8, done: 8, counts: { uploaded: 1, error: 7 } });
    expect(run.results.at(-1)).toMatchObject({ code: 'P01', status: 'uploaded' });
    expect(messageOf(run, 'P04')).toContain('evil.example.com');
    expect(messageOf(run, 'P08')).toContain('nhiều dòng');
    expect(google.connects.some((url) => url.startsWith('evil'))).toBe(false);
  });

  it('stops without uploading when the older files cannot be listed', async () => {
    google.state.folderPublic = false;
    google.setProducts([['P01', google.shopImage('https://media.routine.vn/1.jpg', await sharp(picture).jpeg().toBuffer())]]);
    const run = await runOnce();
    expect(run).toMatchObject({ status: 'failed', done: 0 });
    expect(run.error).toContain('Bất kỳ ai có đường liên kết');
    expect(google.state.uploads).toBe(0);
  });

  it('does not blame the sharing when Google itself fails', async () => {
    google.state.folderPageStatus = 503;
    google.setProducts([['P01', '=IMAGE("https://media.routine.vn/1.jpg")']]);
    const run = await runOnce();
    expect(run.status).toBe('failed');
    expect(run.error).toContain('lỗi kết nối');
    expect(google.state.uploads).toBe(0);
  });

  it('asks to check an upload that Drive did not store as sent', async () => {
    google.state.corruptUploads = true;
    google.setProducts([['P01', google.shopImage('https://media.routine.vn/1.jpg', await sharp(picture).jpeg().toBuffer())]]);
    const run = await runOnce();
    expect(run).toMatchObject({ status: 'partial', counts: { uploaded: 0, check: 1 } });
    expect(run.results[0]!.url).toContain('drive.google.com');
  });

  it('asks to reconnect once Google refuses the sign-in', async () => {
    google.setProducts([['P01', '=IMAGE("https://media.routine.vn/1.jpg")']]);
    google.state.tokenError = 'invalid_grant';
    expect((await runOnce()).error).toContain('kết nối lại');
    expect((await api.get(PRODUCT_IMAGE_API_PATHS.drive)).body).toMatchObject({ connected: false, needsReconnect: true });
    const again = await api.post(PRODUCT_IMAGE_API_PATHS.runs);
    expect(again.status).toBe(409);
  });

  it('stops the whole run when Drive is full', async () => {
    const jpeg = await sharp(picture).jpeg().toBuffer();
    google.setProducts(Array.from({ length: 20 }, (_, index) => [`P${index}`, google.shopImage(`https://media.routine.vn/${index}.jpg`, jpeg)]));
    const { fetch: respond } = google.io;
    google.io.fetch = (async (...args: Parameters<typeof fetch>) =>
      String(args[0]).includes('/upload/') ? Response.json({ error: { errors: [{ reason: 'storageQuotaExceeded' }] } }, { status: 403 }) : respond!(...args)) as typeof fetch;
    const run = await runOnce();
    expect(run).toMatchObject({ status: 'failed', total: 20, done: 0 });
    expect(run.error).toContain('đã đầy');
  });

  it('names the column when the Sheet has no such one, and uses the configured name', async () => {
    google.setProducts([['P01', google.shopImage('https://media.routine.vn/1.jpg', await sharp(picture).jpeg().toBuffer())]]);
    await SettingsModel.updateOne({}, { $set: { productImages: { ...DEFAULT_PRODUCT_IMAGE_SETTINGS, columnName: 'Ảnh khác' } } });
    expect((await runOnce()).error).toContain('Ảnh khác');
    google.state.rows[0]![3] = 'Ảnh khác';
    expect(await runOnce()).toMatchObject({ status: 'ok', counts: { uploaded: 1 } });
  });

  it('refuses a second run and any connection change while one is going', async () => {
    let open!: () => void;
    google.state.gate = new Promise((resolve) => (open = resolve));
    google.setProducts([['P01', google.shopImage('https://media.routine.vn/1.jpg', await sharp(picture).jpeg().toBuffer())]]);
    expect((await api.post(PRODUCT_IMAGE_API_PATHS.runs)).status).toBe(202);
    expect((await api.post(PRODUCT_IMAGE_API_PATHS.runs)).status).toBe(409);
    expect((await api.del(PRODUCT_IMAGE_API_PATHS.drive)).status).toBe(409);
    expect((await api.post(PRODUCT_IMAGE_API_PATHS.driveConnect, { clientId: CLIENT_ID })).status).toBe(409);
    expect(await latest()).toMatchObject({ status: 'running' });
    open();
    await drainActiveWork();
    expect(await latest()).toMatchObject({ status: 'ok', done: 1 });
  });

  it('closes a run left behind by a crash, and one stopped by a restart', async () => {
    await ProductImageRunModel.create({ status: 'running', startedAt: new Date() });
    expect(await latest()).toMatchObject({ status: 'failed', error: expect.stringContaining('ngắt giữa chừng') });

    let open!: () => void;
    google.state.gate = new Promise((resolve) => (open = resolve));
    const jpeg = await sharp(picture).jpeg().toBuffer();
    google.setProducts(Array.from({ length: 12 }, (_, index) => [`P${index}`, google.shopImage(`https://media.routine.vn/${index}.jpg`, jpeg)]));
    await api.post(PRODUCT_IMAGE_API_PATHS.runs);
    await expect.poll(async () => (await latest()).total).toBe(12);
    markStopping();
    open();
    await drainActiveWork();
    const run = await latest();
    expect(run.status).toBe('failed');
    expect(run.error).toContain('khởi động lại');
    expect(run.done).toBeLessThan(12);
  });

  it('refuses to start before the Sheet or Drive is set up', async () => {
    await storeSettings(null);
    expect((await api.post(PRODUCT_IMAGE_API_PATHS.runs)).body.error.message).toContain('Chưa kết nối Google Drive');
    await storeSettings(null, false);
    expect((await api.post(PRODUCT_IMAGE_API_PATHS.runs)).status).toBe(409);
    expect((await api.get(PRODUCT_IMAGE_API_PATHS.latestRun)).body).toEqual({ run: null });
  });
});
