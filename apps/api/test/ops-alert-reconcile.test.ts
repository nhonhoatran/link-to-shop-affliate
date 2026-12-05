import { alertSeverityRank, normalizeSearchText } from '@under30ss/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OpsAlertModel } from '../src/models/ops-alert-model';
import { reconcileAlerts, type AlertCandidate } from '../src/services/alerts/ops-alert-service';
import { startTestApp, type TestApp } from './helpers/test-app';

let testApp: TestApp;
beforeAll(async () => {
  testApp = await startTestApp();
  await OpsAlertModel.init();
});
afterAll(async () => {
  await testApp.stop();
});
beforeEach(async () => {
  await OpsAlertModel.deleteMany({});
});

const rowAlert = (key: string, message = `Lỗi ở ${key}`): AlertCandidate => ({
  type: 'sheet-row-error',
  severity: 'warning',
  subject: { kind: 'sheet-row', key, label: key, tab: 'product', row: 3 },
  message,
});
const T1 = new Date('2026-12-05T01:00:00Z');
const T2 = new Date('2026-12-05T02:00:00Z');
const T3 = new Date('2026-12-05T03:00:00Z');
const find = (key: string) => OpsAlertModel.findOne({ 'subject.key': key }).select('+searchText').lean();

describe('reconcileAlerts', () => {
  it('opens alerts with group, severity rank and accent-folded searchText', async () => {
    await reconcileAlerts('sheet:product', [rowAlert('P1', 'Giá không hợp lệ')], T1);
    const alert = await find('P1');
    expect(alert).toMatchObject({ group: 'sheet-data', severity: 'warning', severityRank: alertSeverityRank('warning'), occurrences: 1, scope: 'sheet:product' });
    expect(alert?.firstSeenAt).toEqual(T1);
    expect(alert?.resolvedAt).toBeUndefined();
    expect(alert?.searchText).toBe(normalizeSearchText('P1 P1 Giá không hợp lệ'));
  });

  it('keeps a still-present alert open and counts the sighting without duplicating it', async () => {
    await reconcileAlerts('sheet:product', [rowAlert('P1')], T1);
    await reconcileAlerts('sheet:product', [rowAlert('P1', 'Nội dung mới')], T2);
    expect(await OpsAlertModel.countDocuments()).toBe(1);
    expect(await find('P1')).toMatchObject({ occurrences: 2, message: 'Nội dung mới', lastSeenAt: T2, firstSeenAt: T1 });
  });

  it('closes an alert that is gone and reopens it when it returns', async () => {
    await reconcileAlerts('sheet:product', [rowAlert('P1'), rowAlert('P2')], T1);
    const closed = await reconcileAlerts('sheet:product', [rowAlert('P2')], T2);
    expect(closed.closed).toBe(1);
    expect((await find('P1'))?.resolvedAt).toEqual(T2);
    expect((await find('P2'))?.resolvedAt).toBeUndefined();

    await reconcileAlerts('sheet:product', [rowAlert('P1'), rowAlert('P2')], T3);
    expect(await find('P1')).toMatchObject({ occurrences: 2, lastSeenAt: T3 });
    expect((await find('P1'))?.resolvedAt).toBeUndefined();
    expect(await OpsAlertModel.countDocuments()).toBe(2);
  });

  it('never touches alerts of another scope', async () => {
    await reconcileAlerts('sheet:product', [rowAlert('P1')], T1);
    await reconcileAlerts('sheet:outfit', [rowAlert('O1')], T1);
    await reconcileAlerts('sheet:outfit', [], T2);
    expect((await find('P1'))?.resolvedAt).toBeUndefined();
    expect((await find('O1'))?.resolvedAt).toEqual(T2);
  });

  it('merges duplicate candidates and drops stale hint and details', async () => {
    await reconcileAlerts('sheet:product', [{ ...rowAlert('P1'), hint: 'h', details: { a: 1 } }], T1);
    await reconcileAlerts('sheet:product', [rowAlert('P1'), rowAlert('P1')], T2);
    const alert = await find('P1');
    expect(alert).toMatchObject({ occurrences: 2 });
    expect(alert).not.toHaveProperty('hint');
    expect(alert).not.toHaveProperty('details');
  });
});
