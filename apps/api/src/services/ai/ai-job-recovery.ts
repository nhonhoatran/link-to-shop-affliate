import { AiJobModel } from '../../models/ai-job-model';

export const INTERRUPTED_MESSAGE = 'Bị gián đoạn do khởi động lại, bấm Chạy lại';

interface RecoveryScope {
  /** Only jobs whose lease ran out; absent = every running job (used at startup, when none can still be alive). */
  expiredBefore?: Date;
  /** Jobs this process is still running. */
  exceptIds?: string[];
}

export const failInterruptedJobs = async (scope: RecoveryScope = {}): Promise<number> => {
  const now = new Date();
  const result = await AiJobModel.updateMany(
    {
      status: 'running',
      ...(scope.expiredBefore ? { leaseUntil: { $lt: scope.expiredBefore } } : {}),
      ...(scope.exceptIds?.length ? { _id: { $nin: scope.exceptIds } } : {}),
    },
    { $set: { status: 'failed', error: INTERRUPTED_MESSAGE, finishedAt: now }, $unset: { leaseUntil: 1 } },
  );
  return result.modifiedCount;
};
