export interface CrashRecoverySnapshot {
  copyId: string;
  docKey: string;
  savedAt: number;
  dirtyAt: number;
  annotationsJson: string;
  stylusStrokesJson: string;
  notebookDocStateJson: string;
}

const RECOVERY_STORAGE_KEY = 'folioforge_rolling_recovery_v1';
const RECOVERY_RING_KEY = 'folioforge_rolling_backups_v1';

export function writeCrashRecoverySnapshot(
  snapshot: CrashRecoverySnapshot
): void {
  try {
    localStorage.setItem(RECOVERY_STORAGE_KEY, JSON.stringify(snapshot));
    // Also maintain a 3-slot rolling backup ring
    const rawRing = localStorage.getItem(RECOVERY_RING_KEY);
    const ring: CrashRecoverySnapshot[] = rawRing ? JSON.parse(rawRing) : [];
    const nextRing = [
      snapshot,
      ...ring.filter((r) => r.copyId !== snapshot.copyId || r.dirtyAt !== snapshot.dirtyAt),
    ].slice(0, 3);
    localStorage.setItem(RECOVERY_RING_KEY, JSON.stringify(nextRing));
  } catch {
    // Ignore quota errors in recovery buffer
  }
}

export function clearCrashRecoverySnapshot(copyId: string): void {
  try {
    const raw = localStorage.getItem(RECOVERY_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as CrashRecoverySnapshot;
    if (parsed.copyId === copyId) {
      localStorage.removeItem(RECOVERY_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export function readCrashRecoverySnapshot(
  copyId: string,
  persistedUpdatedAt: number
): CrashRecoverySnapshot | null {
  try {
    const raw = localStorage.getItem(RECOVERY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CrashRecoverySnapshot;
    if (
      parsed.copyId === copyId &&
      parsed.dirtyAt > persistedUpdatedAt + 500
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function readRollingBackupHistory(): CrashRecoverySnapshot[] {
  try {
    const raw = localStorage.getItem(RECOVERY_RING_KEY);
    return raw ? (JSON.parse(raw) as CrashRecoverySnapshot[]) : [];
  } catch {
    return [];
  }
}
