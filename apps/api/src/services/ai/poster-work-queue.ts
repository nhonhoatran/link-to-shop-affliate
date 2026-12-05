let tail: Promise<unknown> = Promise.resolve();

/** Runs poster decoding work one at a time in this process, so two big posters are never in memory together. */
export const runPosterWork = <T>(work: () => Promise<T>): Promise<T> => {
  const run = tail.then(work, work);
  tail = run.catch(() => undefined);
  return run;
};
