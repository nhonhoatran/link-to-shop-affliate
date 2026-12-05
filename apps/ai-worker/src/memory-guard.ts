import { readFile } from 'node:fs/promises';
import { freemem } from 'node:os';

export type MemoryReader = () => Promise<number | null>;

export const parseMemAvailableMb = (meminfo: string): number | null => {
  const match = /^MemAvailable:\s+(\d+)\s+kB/m.exec(meminfo);
  return match?.[1] ? Math.floor(Number(match[1]) / 1024) : null;
};

/** Reads host-wide MemAvailable (a container sees the host's /proc/meminfo); null where /proc/meminfo does not exist. */
export const readMemAvailableMb: MemoryReader = async () => {
  try {
    return parseMemAvailableMb(await readFile('/proc/meminfo', 'utf8'));
  } catch {
    return null;
  }
};

export const freeMemoryForHealth = async (reader: MemoryReader): Promise<number> =>
  (await reader()) ?? Math.floor(freemem() / (1024 * 1024));
