import { SurveillancePlanDraft, SurveillancePlanRow } from './surveillance-plan-template';

type ZipEntry = [string, Uint8Array<ArrayBuffer>];

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const columns = 'ABCDEFGHIJKLMNOP'.split('');
const columnWidths = [9.54, 19.53, 18.64, 10.54, 24.3, 12.86, 14.97, 41.39, 29.63, 26.07, 16.31, 16.41, 13.31, 17.53, 16.86, 16.08];
const cellPattern = /<c\b[^>]*\/>|<c\b[^>]*>[\s\S]*?<\/c>/g;

export function writeSurveillancePlanXlsx(
  draft: SurveillancePlanDraft,
  template: Uint8Array<ArrayBuffer>
): Uint8Array<ArrayBuffer> {
  const entries = readStoredZip(template);
  const workbookXml = getText(entries, 'xl/workbook.xml');
  const sheetPath = 'xl/worksheets/sheet2.xml';
  const sourceSheetXml = getText(entries, sheetPath);
  const sheetData = /<sheetData\b[^>]*>([\s\S]*?)<\/sheetData>/.exec(sourceSheetXml);
  if (!sheetData) throw new Error('Le modèle Excel ne contient pas la feuille attendue.');

  const sourceRows = new Map<number, string>();
  for (const match of sheetData[1].matchAll(/<row\b[^>]*\/>|<row\b[^>]*>[\s\S]*?<\/row>/g)) {
    const row = match[0];
    const number = Number(attribute(row, 'r'));
    if (number) sourceRows.set(number, row);
  }
  const titleRow = requireRow(sourceRows, 1);
  const referenceRow = requireRow(sourceRows, 4);
  const planNumberRow = requireRow(sourceRows, 6);
  const stageTemplates = new Map([
    [0, requireRow(sourceRows, 12)],
    [1, requireRow(sourceRows, 21)],
    [2, requireRow(sourceRows, 23)],
    [3, requireRow(sourceRows, 52)],
    [4, requireRow(sourceRows, 54)]
  ]);
  const dataTemplates = new Map([
    [0, requireRow(sourceRows, 13)],
    [1, requireRow(sourceRows, 22)],
    [2, requireRow(sourceRows, 22)],
    [3, requireRow(sourceRows, 53)],
    [4, requireRow(sourceRows, 55)]
  ]);
  const stylesByOrder = new Map([...dataTemplates.entries()]
    .map(([order, row]) => [order, getCellStyles(row, Number(attribute(row, 'r')))]));

  const revisionDate = formatDate(draft.revisionDate);
  sourceRows.set(1, setCellText(titleRow, 'O1',
    `${draft.formReference || 'FOR-MI-005'}    \nRevsion :${draft.revision || ''}\n Date MAJ :${revisionDate}`));
  const updatedReferenceRow = setCellText(
    setCellText(referenceRow, 'E4', draft.articleReference),
    'J4',
    draft.articleDesignation
  );
  sourceRows.set(4, setCellText(updatedReferenceRow, 'N4', `${revisionDate}(${draft.revision || ''})`));
  sourceRows.set(6, setCellText(planNumberRow, 'A6', draft.planNumber));

  const headerRows = Array.from({ length: 11 }, (_, index) => requireRow(sourceRows, index + 1));
  const groups = groupRows(draft.rows);
  const outputRows = [...headerRows];
  const outputMerges: string[] = [];
  let nextRow = 12;

  for (const [stage, rows] of groups) {
    const order = stageOrder(stage);
    const stageTemplate = stageTemplates.get(order) ?? stageTemplates.get(0)!;
    outputRows.push(setCellText(relocateRow(stageTemplate, Number(attribute(stageTemplate, 'r')), nextRow), `A${nextRow}`, stage));
    outputMerges.push(`A${nextRow}:P${nextRow}`);
    nextRow++;
    for (const row of rows) {
      const dataTemplate = dataTemplates.get(order) ?? dataTemplates.get(1)!;
      const styles = stylesByOrder.get(order) ?? stylesByOrder.get(1)!;
      outputRows.push(createDataRow(dataTemplate, styles, row, nextRow));
      nextRow++;
    }
  }

  const footerStart = nextRow;
  for (let sourceNumber = 57; sourceNumber <= 61; sourceNumber++) {
    outputRows.push(relocateRow(requireRow(sourceRows, sourceNumber), sourceNumber, nextRow));
    nextRow++;
  }

  const merges = mergeRanges(sourceSheetXml, footerStart - 57, outputMerges);
  let sheetXml = sourceSheetXml.replace(
    /<sheetData\b[^>]*>[\s\S]*?<\/sheetData>/,
    `<sheetData>${outputRows.join('')}</sheetData>`
  );
  sheetXml = sheetXml.replace(/<mergeCells\b[^>]*>[\s\S]*?<\/mergeCells>/, mergeXml(merges));
  sheetXml = sheetXml.replace(/<dimension\b[^>]*\/>/, `<dimension ref="A1:P${nextRow - 1}"/>`);
  sheetXml = sheetXml.replace(/topLeftCell="A\d+"/, 'topLeftCell="A12"');
  entries.set(sheetPath, encoder.encode(sheetXml));

  let updatedWorkbook = updateNamedRange(workbookXml, '_xlnm.Print_Area', `$A$1:$P$${nextRow - 1}`);
  updatedWorkbook = updateNamedRange(updatedWorkbook, 'Excel_BuiltIn__FilterDatabase', `$A$3:$P$${nextRow - 1}`);
  entries.set('xl/workbook.xml', encoder.encode(updatedWorkbook));

  return createZip([...entries.entries()]);
}

function groupRows(rows: SurveillancePlanRow[]): [string, SurveillancePlanRow[]][] {
  const grouped = new Map<string, SurveillancePlanRow[]>();
  for (const row of rows) {
    const stage = row.stage.trim() || 'Étape à définir';
    const group = grouped.get(stage) ?? [];
    group.push(row);
    grouped.set(stage, group);
  }
  return [...grouped.entries()].sort(([left], [right]) => stageOrder(left) - stageOrder(right));
}

function stageOrder(stage: string): number {
  const value = stage.toLocaleLowerCase();
  if (value.includes('réception')) return 0;
  if (value.includes('prépar') || value.includes('matière')) return 1;
  if (value.includes('injection') || value.includes('production') || value.includes('fabrication')) return 2;
  if (value.includes('condition') || value.includes('emball')) return 3;
  if (value.includes('expédition') || value.includes('livraison') || value.includes('stock')) return 4;
  return 5;
}

function createDataRow(
  template: string,
  styles: Map<string, string>,
  row: SurveillancePlanRow,
  number: number
): string {
  const values = [
    row.operationCode, row.designation, row.equipment, row.characteristicNo,
    row.productCharacteristic, row.processCharacteristic, row.criticality,
    row.productSpecification, row.processSpecification, row.measurementMethod,
    row.sampleSize, row.frequency, row.operator, row.procedure, row.recordForm, row.reactionPlan
  ];
  const opening = /^<row\b[^>]*>/.exec(template)?.[0];
  if (!opening) throw new Error('Le modèle Excel ne contient pas de ligne de données valide.');
  const height = estimateRowHeight(values);
  const rowOpening = opening
    .replace(/\br="\d+"/, `r="${number}"`)
    .replace(/\bht="[^"]*"/, `ht="${height}"`)
    .replace(/\bcustomHeight="[^"]*"/, 'customHeight="true"');
  const cells = columns.map((column, index) => {
    const style = styles.get(column) ?? '0';
    const value = values[index] || '';
    const openingCell = `<c r="${column}${number}" s="${style}"`;
    return value
      ? `${openingCell} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`
      : `${openingCell}/>`;
  }).join('');
  return `${rowOpening}${cells}</row>`;
}

function estimateRowHeight(values: string[]): string {
  const lines = values.reduce((maximum, value, index) => {
    const width = Math.max(4, columnWidths[index] * 0.9);
    const wrapped = value.split(/\r?\n/).reduce((total, line) => total + Math.max(1, Math.ceil(line.length / width)), 0);
    return Math.max(maximum, wrapped);
  }, 1);
  return String(Math.min(180, Math.max(37.5, Math.ceil(lines * 13.5 * 4) / 4)));
}

function getCellStyles(row: string, rowNumber: number): Map<string, string> {
  const styles = new Map<string, string>();
  for (const match of row.matchAll(cellPattern)) {
    const cell = match[0];
    const ref = attribute(cell, 'r');
    const reference = /^([A-Z]+)\d+$/.exec(ref);
    if (reference) styles.set(reference[1], attribute(cell, 's') || '0');
  }
  if (styles.size !== columns.length) {
    throw new Error(`Le modèle Excel ne contient pas les styles attendus sur la ligne ${rowNumber}.`);
  }
  return styles;
}

function mergeRanges(sheetXml: string, footerShift: number, dynamic: string[]): string[] {
  const block = /<mergeCells\b[^>]*>([\s\S]*?)<\/mergeCells>/.exec(sheetXml);
  if (!block) throw new Error('Le modèle Excel ne contient pas les en-têtes fusionnés attendus.');
  const ranges = [...block[1].matchAll(/<mergeCell\b[^>]*\bref="([^"]+)"[^>]*\/>/g)]
    .map(match => match[1]);
  const retained = ranges.flatMap(range => {
    const bounds = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(range);
    if (!bounds) return [];
    const first = Number(bounds[2]);
    const last = Number(bounds[4]);
    if (last <= 11) return [range];
    if (first >= 57) {
      return [`${bounds[1]}${first + footerShift}:${bounds[3]}${last + footerShift}`];
    }
    return [];
  });
  return [...retained, ...dynamic].sort((left, right) => mergeStartRow(left) - mergeStartRow(right) || left.localeCompare(right));
}

function mergeStartRow(range: string): number {
  return Number(/^[A-Z]+(\d+):/.exec(range)?.[1] ?? 0);
}

function mergeXml(ranges: string[]): string {
  const mergeCells = ranges.map(range => '<mergeCell ref="' + range + '"/>').join('');
  return '<mergeCells count="' + ranges.length + '">' + mergeCells + '</mergeCells>';
}

function setCellText(row: string, address: string, value: string): string {
  let found = false;
  const updated = row.replace(cellPattern, cell => {
    if (attribute(cell, 'r') !== address) return cell;
    found = true;
    const tagEnd = cell.indexOf('>');
    let opening = removeCellTypeAttribute(cell.slice(0, tagEnd)).replace(/\/$/, '');
    if (!value) return `${opening}/>`;
    opening += ' t="inlineStr"';
    return `${opening}><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
  });
  if (!found) throw new Error(`Le modèle Excel ne contient pas la cellule ${address}.`);
  return updated;
}

function relocateRow(row: string, from: number, to: number): string {
  const opening = /^<row\b[^>]*>/.exec(row)?.[0];
  if (!opening) throw new Error('Le modèle Excel contient une ligne invalide.');
  const updatedOpening = opening.replace(/\br="\d+"/, `r="${to}"`);
  const end = row.lastIndexOf('</row>');
  const body = row.slice(opening.length, end).replace(/(<c\b[^>]*\br="[A-Z]+)\d+"/g, (_, prefix: string) => `${prefix}${to}"`);
  return `${updatedOpening}${body}</row>`;
}

function updateNamedRange(workbookXml: string, name: string, range: string): string {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
  const pattern = new RegExp(String.raw`(<definedName\b[^>]*name="${escapedName}"[^>]*>)[\s\S]*?(<\/definedName>)`);
  if (!pattern.test(workbookXml)) return workbookXml;
  return workbookXml.replace(pattern, (_, opening: string, closing: string) =>
    `${opening}&apos;Plan de surveillance&apos;!${range}${closing}`
  );
}

function requireRow(rows: Map<number, string>, number: number): string {
  const row = rows.get(number);
  if (!row) throw new Error(`Le modèle Excel ne contient pas la ligne ${number}.`);
  return row;
}

function attribute(xml: string, name: string): string {
  return new RegExp(String.raw`\b${name}="([^"]*)"`).exec(xml)?.[1] ?? '';
}

function formatDate(value: string): string {
  const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (isoDate) return `${isoDate[3]}/${isoDate[2]}/${isoDate[1]}`;
  return value;
}

function escapeXml(value: string): string {
  const validXmlCharacters: string[] = [];
  for (let index = 0; index < value.length;) {
    const code = value.codePointAt(index)!;
    if (code === 0x09 || code === 0x0a || code === 0x0d
        || (code >= 0x20 && code <= 0xd7ff)
        || (code >= 0xe000 && code <= 0xfffd)) {
      validXmlCharacters.push(String.fromCodePoint(code));
    }
    index += code > 0xffff ? 2 : 1;
  }
  return validXmlCharacters.join('')
    .replace(/[&<>"']/g, character => {
      switch (character) {
        case '&': return '&amp;';
        case '<': return '&lt;';
        case '>': return '&gt;';
        case '"': return '&quot;';
        default: return '&apos;';
      }
    });
}

function removeCellTypeAttribute(tag: string): string {
  const attribute = 't="';
  let nameStart = tag.indexOf(attribute);
  while (nameStart >= 0 && (nameStart === 0 || !isWhitespace(tag[nameStart - 1]))) {
    nameStart = tag.indexOf(attribute, nameStart + attribute.length);
  }
  if (nameStart < 0) return tag;
  const valueEnd = tag.indexOf('"', nameStart + attribute.length);
  if (valueEnd < 0) return tag;
  let attributeStart = nameStart - 1;
  while (attributeStart > 0 && isWhitespace(tag[attributeStart - 1])) attributeStart--;
  return tag.slice(0, attributeStart) + tag.slice(valueEnd + 1);
}

function isWhitespace(character: string): boolean {
  return character === ' ' || character === '\t' || character === '\n' || character === '\r';
}

function getText(entries: Map<string, Uint8Array<ArrayBuffer>>, path: string): string {
  const entry = entries.get(path);
  if (!entry) throw new Error(`Le modèle Excel est incomplet (${path}).`);
  return decoder.decode(entry);
}

function readStoredZip(bytes: Uint8Array<ArrayBuffer>): Map<string, Uint8Array<ArrayBuffer>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entries = new Map<string, Uint8Array<ArrayBuffer>>();
  let offset = 0;
  while (offset + 4 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
    const flags = view.getUint16(offset + 6, true);
    const method = view.getUint16(offset + 8, true);
    const compressedSize = view.getUint32(offset + 18, true);
    const uncompressedSize = view.getUint32(offset + 22, true);
    const nameLength = view.getUint16(offset + 26, true);
    const extraLength = view.getUint16(offset + 28, true);
    if ((flags & 0x0008) !== 0 || method !== 0 || compressedSize !== uncompressedSize) {
      throw new Error('Le modèle Excel utilise une compression non prise en charge.');
    }
    const nameStart = offset + 30;
    const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLength));
    const dataStart = nameStart + nameLength + extraLength;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > bytes.length) throw new Error('Le modèle Excel est tronqué.');
    entries.set(name, bytes.slice(dataStart, dataEnd));
    offset = dataEnd;
  }
  if (!entries.size || offset + 4 > bytes.length || view.getUint32(offset, true) !== 0x02014b50) {
    throw new Error('Le modèle Excel ne peut pas être lu.');
  }
  return entries;
}

function createZip(files: ZipEntry[]): Uint8Array<ArrayBuffer> {
  const localParts: Uint8Array<ArrayBuffer>[] = [];
  const centralParts: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  for (const [name, data] of files) {
    const nameBytes = encoder.encode(name);
    const checksum = crc32(data);
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const local = new DataView(localHeader.buffer);
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true);
    local.setUint32(14, checksum, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, nameBytes.length, true);
    localHeader.set(nameBytes, 30);
    localParts.push(localHeader, data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const central = new DataView(centralHeader.buffer);
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    central.setUint16(6, 20, true);
    central.setUint16(8, 0x0800, true);
    central.setUint16(10, 0, true);
    central.setUint32(16, checksum, true);
    central.setUint32(20, data.length, true);
    central.setUint32(24, data.length, true);
    central.setUint16(28, nameBytes.length, true);
    central.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);
    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }
  const centralDirectory = concatenate(centralParts);
  const localFiles = concatenate(localParts);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, files.length, true);
  endView.setUint16(10, files.length, true);
  endView.setUint32(12, centralDirectory.length, true);
  endView.setUint32(16, localFiles.length, true);
  return concatenate([localFiles, centralDirectory, end]);
}

function concatenate(parts: Uint8Array<ArrayBuffer>[]): Uint8Array<ArrayBuffer> {
  const result = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function crc32(bytes: Uint8Array<ArrayBuffer>): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
