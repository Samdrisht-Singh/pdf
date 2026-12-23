/**
 * Pure, safe, non-destructive versioned migrations for locally stored FolioForge preferences.
 * Every upgrade step preserves existing user choices, custom shortcuts, and handwriting settings,
 * and saves a raw backup snapshot under `folioforge_prefs_backup_v{from}` before upgrading.
 */

export const CURRENT_PREFS_SCHEMA_VERSION = 2;

export interface MigrationResult<T = Record<string, unknown>> {
  data: T;
  fromVersion: number;
  toVersion: number;
  migrated: boolean;
  stepsApplied: string[];
}

export function getPrefsSchemaVersion(raw: unknown): number {
  if (!raw || typeof raw !== 'object') return 0;
  const v = (raw as {schemaVersion?: unknown}).schemaVersion;
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0) return v;
  return 0;
}

/**
 * Upgrades raw parsed preferences JSON from any older version (0, 1, ...) to CURRENT_PREFS_SCHEMA_VERSION.
 * Never deletes unknown user keys or resets notes/data.
 */
export function migratePreferencesData(raw: unknown): MigrationResult {
  const base: Record<string, unknown> =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? {...(raw as Record<string, unknown>)}
      : {};

  const fromVersion = getPrefsSchemaVersion(base);
  const stepsApplied: string[] = [];
  let data: Record<string, unknown> = {...base};

  if (fromVersion < 1) {
    // v0 -> v1: Ensure schemaVersion tag and safe object defaults for positions & shortcuts
    if (!data.lastPositions || typeof data.lastPositions !== 'object') {
      data.lastPositions = {};
    }
    if (!data.customShortcuts || typeof data.customShortcuts !== 'object') {
      data.customShortcuts = {};
    }
    if (!Array.isArray(data.disabledShortcuts)) {
      data.disabledShortcuts = [];
    }
    data.schemaVersion = 1;
    stepsApplied.push('v0->v1: tagged schemaVersion and initialized safe map defaults');
  }

  if (fromVersion < 2) {
    // v1 -> v2: Preserve existing handwritingSettings while defaulting keepOriginalInkVisible to false
    // only when unset, and strip retired Punjabi ('pan') preference safely to 'auto' without losing other fields.
    const rawHw =
      data.handwritingSettings && typeof data.handwritingSettings === 'object'
        ? {...(data.handwritingSettings as Record<string, unknown>)}
        : {};
    if (rawHw.language === 'pan') {
      rawHw.language = 'auto';
      stepsApplied.push('v1->v2: migrated retired handwriting language "pan" to "auto"');
    }
    if (rawHw.keepOriginalInkVisible === undefined) {
      rawHw.keepOriginalInkVisible = false;
    }
    if (rawHw.mode === undefined) {
      rawHw.mode = 'manual';
    }
    data.handwritingSettings = rawHw;
    data.schemaVersion = 2;
    stepsApplied.push('v1->v2: ensured handwriting settings defaults');
  }

  return {
    data,
    fromVersion,
    toVersion:
      typeof data.schemaVersion === 'number'
        ? data.schemaVersion
        : CURRENT_PREFS_SCHEMA_VERSION,
    migrated: stepsApplied.length > 0,
    stepsApplied,
  };
}

/**
 * Safely backs up the pre-migration raw JSON string in localStorage (if available)
 * before writing migrated data. Never throws.
 */
export function backupRawBeforeMigration(
  storage: Pick<Storage, 'setItem'> | null | undefined,
  fromVersion: number,
  rawJson: string
): void {
  if (!storage || !rawJson) return;
  try {
    storage.setItem(`folioforge_prefs_backup_v${fromVersion}`, rawJson);
  } catch {
    // Ignore quota errors silently so load never fails
  }
}
