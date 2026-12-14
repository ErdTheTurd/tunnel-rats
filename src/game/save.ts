import {
  MUTE_KEY,
  SAVE_BACKUP_KEY,
  SAVE_CORRUPT_KEY,
  SAVE_KEY,
  SAVE_VERSION,
} from './constants';
import type { SaveData } from './types';

function storage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

function defaults(): SaveData {
  return {
    v: SAVE_VERSION,
    muted: false,
    completedOnce: false,
    bestDisarmed: 0,
    listenCuesHeard: 0,
    runs: 0,
  };
}

function asFiniteNumber(v: unknown, fallback: number): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function asBool(v: unknown, fallback: boolean): boolean {
  if (typeof v === 'boolean') return v;
  if (v === 0 || v === '0' || v === 'false') return false;
  if (v === 1 || v === '1' || v === 'true') return true;
  return fallback;
}

/**
 * Merge known fields without wiping unknown future keys or higher schema versions.
 */
export function normalizeSave(raw: unknown): SaveData {
  const base = defaults();
  if (!raw || typeof raw !== 'object') return base;
  const o = raw as Record<string, unknown>;
  const merged: SaveData = { ...base, ...o };
  merged.v = asFiniteNumber(o.v, SAVE_VERSION);
  // Never downgrade a future schema version number on write path callers.
  if (merged.v < SAVE_VERSION) merged.v = SAVE_VERSION;
  merged.muted = asBool(o.muted, base.muted);
  merged.completedOnce = asBool(o.completedOnce, base.completedOnce);
  merged.bestDisarmed = Math.max(0, asFiniteNumber(o.bestDisarmed, 0));
  merged.listenCuesHeard = Math.max(0, asFiniteNumber(o.listenCuesHeard, 0));
  merged.runs = Math.max(0, asFiniteNumber(o.runs, 0));
  return merged;
}

function parseBlob(text: string | null): SaveData | null {
  if (text == null || text === '') return null;
  try {
    return normalizeSave(JSON.parse(text));
  } catch {
    return null;
  }
}

function writeRaw(key: string, json: string): boolean {
  const s = storage();
  if (!s) return false;
  try {
    s.setItem(key, json);
    return true;
  } catch {
    return false;
  }
}

export function loadSave(): SaveData {
  const s = storage();
  if (!s) return defaults();

  const primaryText = s.getItem(SAVE_KEY);
  const primary = parseBlob(primaryText);
  if (primary) {
    // Mirror readable primary into backup.
    writeRaw(SAVE_BACKUP_KEY, JSON.stringify(primary));
    return primary;
  }

  if (primaryText != null && primaryText !== '') {
    // Keep corrupt blob; do not overwrite on load.
    try {
      s.setItem(SAVE_CORRUPT_KEY, primaryText);
    } catch {
      /* ignore */
    }
  }

  const backup = parseBlob(s.getItem(SAVE_BACKUP_KEY));
  if (backup) {
    // Restore primary from backup when possible.
    writeRaw(SAVE_KEY, JSON.stringify(backup));
    return backup;
  }

  // Fresh player: no write.
  return defaults();
}

export function saveSave(data: SaveData): SaveData {
  const s = storage();
  const next = normalizeSave(data);
  // Preserve higher version if already present in storage (stale tab safety + future schema).
  if (s) {
    const latest = parseBlob(s.getItem(SAVE_KEY)) ?? parseBlob(s.getItem(SAVE_BACKUP_KEY));
    if (latest) {
      const merged: SaveData = {
        ...latest,
        ...next,
        v: Math.max(asFiniteNumber(latest.v, SAVE_VERSION), asFiniteNumber(next.v, SAVE_VERSION)),
        completedOnce: Boolean(latest.completedOnce || next.completedOnce),
        bestDisarmed: Math.max(latest.bestDisarmed, next.bestDisarmed),
        listenCuesHeard: Math.max(latest.listenCuesHeard, next.listenCuesHeard),
        runs: Math.max(latest.runs, next.runs),
        muted: next.muted,
      };
      // Keep unknown keys from whichever side has them.
      for (const k of Object.keys(latest)) {
        if (!(k in merged)) merged[k] = latest[k];
      }
      for (const k of Object.keys(next)) {
        if (!(k in latest) && k !== 'v') merged[k] = next[k];
      }
      const json = JSON.stringify(merged);
      writeRaw(SAVE_KEY, json);
      writeRaw(SAVE_BACKUP_KEY, json);
      return merged;
    }
  }

  const json = JSON.stringify(next);
  writeRaw(SAVE_KEY, json);
  writeRaw(SAVE_BACKUP_KEY, json);
  return next;
}

export function recordRunResult(
  save: SaveData,
  result: { escaped: boolean; disarmed: number; listenHeard: number; mission?: string },
): SaveData {
  const done = Array.isArray(save.missionsCompleted) ? (save.missionsCompleted as string[]) : [];
  return saveSave({
    ...save,
    lastMission: result.mission ?? save.lastMission,
    missionsCompleted: result.escaped && result.mission && !done.includes(result.mission) ? [...done, result.mission] : done,
    runs: save.runs + 1,
    completedOnce: save.completedOnce || result.escaped,
    bestDisarmed: Math.max(save.bestDisarmed, result.disarmed),
    listenCuesHeard: Math.max(save.listenCuesHeard, result.listenHeard),
  });
}

export function readMutedPreference(save: SaveData): boolean {
  const s = storage();
  if (s) {
    const m = s.getItem(MUTE_KEY);
    if (m === '1') return true;
    if (m === '0') return false;
  }
  return save.muted;
}

export function writeMutedPreference(muted: boolean, save: SaveData): SaveData {
  const s = storage();
  if (s) {
    try {
      s.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      /* ignore */
    }
  }
  return saveSave({ ...save, muted });
}
