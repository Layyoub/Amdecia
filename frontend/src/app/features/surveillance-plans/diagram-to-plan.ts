import { MaterialInput, ProcessStep, SynoptiqueData } from '../synoptiques/synoptique-model';
import { SurveillancePlanDraft, SurveillancePlanRow } from './surveillance-plan-template';

export function createPlanFromDiagram(diagram: SynoptiqueData, synoptiqueId = ''): SurveillancePlanDraft {
  const materials = diagram.inputs.map((material, index) => materialRow(material, index));
  const operations = diagram.steps.map((step, index) => operationRow(step, index));

  return {
    planNumber: diagram.reference || 'Plan de surveillance',
    formReference: 'FOR-MI-005',
    articleReference: diagram.reference,
    articleDesignation: diagram.designation,
    revision: diagram.revision,
    revisionDate: toIsoDate(diagram.revisionDate),
    cover: {
      sourceReference: diagram.reference,
      sourceDesignation: diagram.designation,
      sourceMaterialCount: String(diagram.inputs.length),
      sourceStepCount: String(diagram.steps.length),
      sourceSynoptiqueId: synoptiqueId
    },
    history: [],
    rows: [...materials, ...operations]
  };
}

export function parseDiagram(value: unknown): SynoptiqueData | null {
  if (!value || typeof value !== 'object') return null;
  const source = value as Record<string, unknown>;
  if (!Array.isArray(source['inputs']) || !Array.isArray(source['steps'])) return null;

  const inputs = source['inputs'].map(parseMaterial);
  const steps = source['steps'].map(parseStep);
  if (inputs.includes(null) || steps.includes(null)) return null;

  return {
    reference: requiredString(source, 'reference'),
    designation: requiredString(source, 'designation'),
    formRef: requiredString(source, 'formRef'),
    revision: requiredString(source, 'revision'),
    title: requiredString(source, 'title'),
    revisionDate: requiredString(source, 'revisionDate'),
    elaboratedBy: requiredString(source, 'elaboratedBy'),
    verifiedBy: requiredString(source, 'verifiedBy'),
    validatedBy: requiredString(source, 'validatedBy'),
    inputs: inputs as MaterialInput[],
    steps: steps as ProcessStep[]
  };
}

function parseMaterial(value: unknown): MaterialInput | null {
  if (!value || typeof value !== 'object') return null;
  const input = value as Record<string, unknown>;
  if (typeof input['label'] !== 'string') return null;
  return {
    id: requiredString(input, 'id'),
    label: input['label'],
    reference: requiredString(input, 'reference'),
    controlForm: requiredString(input, 'controlForm'),
    procedure: requiredString(input, 'procedure'),
    withStock: input['withStock'] === true
  };
}

function parseStep(value: unknown): ProcessStep | null {
  if (!value || typeof value !== 'object') return null;
  const step = value as Record<string, unknown>;
  const kinds = ['OPERATION', 'CONTROL', 'PACKAGING', 'RELEASE_CONTROL', 'FINAL_STOCK'];
  if (typeof step['label'] !== 'string' || typeof step['kind'] !== 'string' || !kinds.includes(step['kind'])) return null;
  return {
    id: requiredString(step, 'id'),
    kind: step['kind'] as ProcessStep['kind'],
    label: step['label'],
    operationCode: requiredString(step, 'operationCode'),
    performerTag: requiredString(step, 'performerTag'),
    phase: requiredString(step, 'phase'),
    nok: step['nok'] === true,
    document: requiredString(step, 'document')
  };
}

function requiredString(source: Record<string, unknown>, key: string): string {
  return typeof source[key] === 'string' ? source[key] as string : '';
}

function materialRow(material: MaterialInput, index: number): SurveillancePlanRow {
  return {
    id: `diagram-material-${index + 1}`,
    stage: 'Contrôle réception',
    operationCode: '',
    designation: `Matière entrante — ${material.label}`,
    equipment: '',
    characteristicNo: '',
    productCharacteristic: material.label,
    processCharacteristic: '',
    criticality: '',
    productSpecification: material.reference,
    processSpecification: '',
    measurementMethod: '',
    sampleSize: '',
    frequency: '',
    operator: '',
    procedure: material.procedure,
    recordForm: material.controlForm,
    reactionPlan: ''
  };
}

function operationRow(step: ProcessStep, index: number): SurveillancePlanRow {
  return {
    id: `diagram-step-${index + 1}`,
    stage: stageFor(step),
    operationCode: step.operationCode,
    designation: step.label,
    equipment: '',
    characteristicNo: '',
    productCharacteristic: ['CONTROL', 'RELEASE_CONTROL'].includes(step.kind) ? step.label : '',
    processCharacteristic: '',
    criticality: '',
    productSpecification: '',
    processSpecification: '',
    measurementMethod: '',
    sampleSize: '',
    frequency: '',
    operator: step.performerTag,
    procedure: step.document,
    recordForm: '',
    reactionPlan: ''
  };
}

function stageFor(step: ProcessStep): string {
  const phase = step.phase.toLocaleLowerCase();
  if (phase.includes('prépar') || phase.includes('matière')) return 'Préparation MP';
  if (phase.includes('condition') || phase.includes('emball')) return 'Conditionnement préservation';
  if (phase.includes('expédition') || phase.includes('livraison') || phase.includes('stock')) return 'Expédition / Livraison';
  if (phase.includes('production') || phase.includes('injection') || phase.includes('fabrication')) return 'Injection';
  if (step.kind === 'FINAL_STOCK') return 'Expédition / Livraison';
  return step.phase || 'Processus';
}

function toIsoDate(value: string): string {
  const localDate = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (localDate) return `${localDate[3]}-${localDate[2].padStart(2, '0')}-${localDate[1].padStart(2, '0')}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '';
}
