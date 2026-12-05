import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { JobLeaseModel } from '../src/models/job-lease-model';
import { acquireLease, releaseLease, renewLease, withLease } from '../src/services/automation/job-lease-service';
import { startTestApp, type TestApp } from './helpers/test-app';

let testApp: TestApp;
beforeAll(async () => {
  testApp = await startTestApp();
  await JobLeaseModel.init();
});
afterAll(async () => {
  await testApp.stop();
});
beforeEach(async () => {
  await JobLeaseModel.deleteMany({});
});

describe('job lease', () => {
  it('lets exactly one of two concurrent owners take it', async () => {
    const results = await Promise.all(['a', 'b', 'c', 'd'].map((owner) => acquireLease('job', owner, 60_000)));
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it('is re-entrant for its owner and refused to others while live', async () => {
    expect(await acquireLease('job', 'a', 60_000)).toBe(true);
    expect(await acquireLease('job', 'a', 60_000)).toBe(true);
    expect(await acquireLease('job', 'b', 60_000)).toBe(false);
  });

  it('can be taken over after it expires', async () => {
    const t0 = Date.now();
    expect(await acquireLease('job', 'a', 1_000, () => t0)).toBe(true);
    expect(await acquireLease('job', 'b', 1_000, () => t0 + 500)).toBe(false);
    expect(await acquireLease('job', 'b', 1_000, () => t0 + 1_500)).toBe(true);
    expect(await renewLease('job', 'a', 1_000)).toBe(false);
  });

  it('frees the lease on release and when the job throws', async () => {
    await acquireLease('job', 'a', 60_000);
    await releaseLease('job', 'a');
    expect(await acquireLease('job', 'b', 60_000)).toBe(true);
    await releaseLease('job', 'b');

    await expect(withLease('job', 60_000, async () => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    expect(await JobLeaseModel.countDocuments({ _id: 'job' })).toBe(0);
  });

  it('skips the job while another owner holds the lease', async () => {
    await acquireLease('job', 'other', 60_000);
    let ran = false;
    expect(await withLease('job', 60_000, async () => void (ran = true))).toBeNull();
    expect(ran).toBe(false);
  });
});
