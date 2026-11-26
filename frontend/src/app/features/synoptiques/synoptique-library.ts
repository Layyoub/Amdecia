import { MaterialInput, ProcessStep, SynoptiqueData } from './synoptique-model';

const libraryKey = 'amdecia-synoptiques';
const draftKey = 'amdecia-synoptique-draft';

export interface SavedSynoptique {
  id: string;
  data: SynoptiqueData;
  updatedAt: string;
  isDraft?: boolean;
}

export function getSavedSynoptiques(): SavedSynoptique[] {
  const raw = localStorage.getItem(libraryKey);
  if (!raw) return [];
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value)) throw new Error('La bibliothèque des synoptiques est invalide.');
  return value.map(parseSavedSynoptique).sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

export function getSelectableSynoptiques(): SavedSynoptique[] {
  const saved = getSavedSynoptiques();
  const draft = getCurrentSynoptiqueDraft();
  if (!draft || saved.some(item => JSON.stringify(item.data) === JSON.stringify(draft))) return saved;
  return [{ id: 'current-draft', data: draft, updatedAt: '', isDraft: true }, ...saved];
}

export function getSavedSynoptique(id: string): SavedSynoptique | null {
  return getSavedSynoptiques().find(item => item.id === id) ?? null;
}

export function getCurrentSynoptiqueDraft(): SynoptiqueData | null {
  const raw = localStorage.getItem(draftKey);
  if (!raw) return null;
  const value: unknown = JSON.parse(raw);
  if (!isSynoptiqueData(value)) throw new Error('Le brouillon du synoptique est invalide.');
  return value;
}

export function saveSynoptique(data: SynoptiqueData, id?: string): SavedSynoptique {
  const saved = getSavedSynoptiques();
  const record: SavedSynoptique = {
    id: id || globalThis.crypto?.randomUUID?.() || `synoptique-${Date.now()}`,
    data,
    updatedAt: new Date().toISOString()
  };
  localStorage.setItem(libraryKey, JSON.stringify([
    record,
    ...saved.filter(item => item.id !== record.id)
  ]));
  localStorage.setItem(draftKey, JSON.stringify(data));
  return record;
}

function parseSavedSynoptique(value: unknown): SavedSynoptique {
  if (!value || typeof value !== 'object') throw new Error('Un synoptique enregistré est invalide.');
  const record = value as Record<string, unknown>;
  if (typeof record['id'] !== 'string' || typeof record['updatedAt'] !== 'string' || !isSynoptiqueData(record['data'])) {
    throw new Error('Un synoptique enregistré est incomplet. Ouvrez-le et enregistrez-le à nouveau.');
  }
  return { id: record['id'], updatedAt: record['updatedAt'], data: record['data'] };
}

function isSynoptiqueData(value: unknown): value is SynoptiqueData {
  if (!value || typeof value !== 'object') return false;
  const data = value as Record<string, unknown>;
  const requiredText = ['reference', 'designation', 'formRef', 'revision', 'title', 'revisionDate', 'elaboratedBy', 'verifiedBy', 'validatedBy'];
  return requiredText.every(key => typeof data[key] === 'string')
    && Array.isArray(data['inputs'])
    && data['inputs'].every(isMaterialInput)
    && Array.isArray(data['steps'])
    && data['steps'].every(isProcessStep);
}

function isMaterialInput(value: unknown): value is MaterialInput {
  if (!value || typeof value !== 'object') return false;
  const material = value as Record<string, unknown>;
  return ['id', 'label', 'reference', 'controlForm', 'procedure'].every(key => typeof material[key] === 'string')
    && typeof material['withStock'] === 'boolean';
}

function isProcessStep(value: unknown): value is ProcessStep {
  if (!value || typeof value !== 'object') return false;
  const step = value as Record<string, unknown>;
  const kinds = ['OPERATION', 'CONTROL', 'PACKAGING', 'RELEASE_CONTROL', 'FINAL_STOCK'];
  return ['id', 'label', 'operationCode', 'performerTag', 'phase', 'document'].every(key => typeof step[key] === 'string')
    && typeof step['kind'] === 'string'
    && kinds.includes(step['kind'])
    && typeof step['nok'] === 'boolean';
}
