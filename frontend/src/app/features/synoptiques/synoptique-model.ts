export type StepKind = 'OPERATION' | 'CONTROL' | 'PACKAGING' | 'RELEASE_CONTROL' | 'FINAL_STOCK';

export interface MaterialInput {
  id: string;
  label: string;
  reference: string;
  controlForm: string;
  procedure: string;
  withStock: boolean;
}

export interface ProcessStep {
  id: string;
  kind: StepKind;
  label: string;
  operationCode: string;
  performerTag: string;
  phase: string;
  nok: boolean;
  document: string;
}

export interface SynoptiqueData {
  reference: string;
  designation: string;
  formRef: string;
  revision: string;
  title: string;
  revisionDate: string;
  elaboratedBy: string;
  verifiedBy: string;
  validatedBy: string;
  inputs: MaterialInput[];
  steps: ProcessStep[];
}
