export interface MaterialInput { id: string; label: string; reference: string; controlForm: string; procedure: string; withStock: boolean; }
export interface ProcessStep { id: string; kind: string; label: string; operationCode: string; performerTag: string; phase: string; nok: boolean; }
export interface SynoptiqueExport { reference: string; designation: string; formRef: string; revision: string; title: string; inputs: MaterialInput[]; steps: ProcessStep[]; }
