import {openDB, type DBSchema, type IDBPDatabase} from 'idb';
import type {HandwritingEngineId, StylusStroke} from '../types/document';

export interface HandwritingEngineRunRecord {
  engineId: HandwritingEngineId;
  engineLabel: string;
  text: string;
  wordAccuracyPct: number;
  charAccuracyPct: number;
  latencyMs: number;
  confidencePct: number;
  ranAt: number;
}

export interface HandwritingTestSample {
  id: string;
  prompt: string;
  category: 'print' | 'lowercase' | 'cursive' | 'sentence' | 'digits';
  strokes: StylusStroke[];
  surfaceWidth: number;
  surfaceHeight: number;
  inputType: 'stylus' | 'touch' | 'mouse';
  createdAt: number;
  runs: HandwritingEngineRunRecord[];
}

interface HwTestDBSchema extends DBSchema {
  samples: {
    key: string;
    value: HandwritingTestSample;
    indexes: {'by-created': number};
  };
}

const DB_NAME = 'folioforge_hw_test_samples_v1';
let dbPromise: Promise<IDBPDatabase<HwTestDBSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<HwTestDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<HwTestDBSchema>(DB_NAME, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('samples')) {
          const store = db.createObjectStore('samples', {keyPath: 'id'});
          store.createIndex('by-created', 'createdAt');
        }
      },
    });
  }
  return dbPromise;
}

export async function listHandwritingTestSamples(): Promise<HandwritingTestSample[]> {
  try {
    const db = await getDb();
    const all = await db.getAll('samples');
    return all.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function saveHandwritingTestSample(
  sample: HandwritingTestSample
): Promise<void> {
  const db = await getDb();
  await db.put('samples', sample);
}

export async function deleteHandwritingTestSample(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('samples', id);
}

export async function clearHandwritingTestSamples(): Promise<void> {
  const db = await getDb();
  await db.clear('samples');
}
