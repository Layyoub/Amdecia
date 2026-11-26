export interface SurveillancePlanRow {
  id: string;
  stage: string;
  operationCode: string;
  designation: string;
  equipment: string;
  characteristicNo: string;
  productCharacteristic: string;
  processCharacteristic: string;
  criticality: string;
  productSpecification: string;
  processSpecification: string;
  measurementMethod: string;
  sampleSize: string;
  frequency: string;
  operator: string;
  procedure: string;
  recordForm: string;
  reactionPlan: string;
}

export interface SurveillanceHistoryRow {
  id: string;
  revision: string;
  description: string;
  performedBy: string;
  approvedBy: string;
  date: string;
}

export interface SurveillancePlanDraft {
  planNumber: string;
  formReference: string;
  articleReference: string;
  articleDesignation: string;
  revision: string;
  revisionDate: string;
  cover: Record<string, string>;
  history: SurveillanceHistoryRow[];
  rows: SurveillancePlanRow[];
}

export function createBlankPlan(): SurveillancePlanDraft {
  return {
    planNumber: '',
    formReference: 'FOR-MI-005',
    articleReference: '',
    articleDesignation: '',
    revision: '00',
    revisionDate: new Date().toISOString().slice(0, 10),
    cover: {},
    history: [],
    rows: []
  };
}
