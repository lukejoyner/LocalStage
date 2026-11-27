import type { PatchEntry } from '@stageplot/shared';

const headers = ['Patch #', 'From', 'To', 'Cable Type', 'Signal Type', 'Notes'];

function escapeCsv(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function createPatchCsv(entries: PatchEntry[]): string {
  const rows = [
    headers,
    ...[...entries]
      .sort((a, b) => a.channelNumber.localeCompare(b.channelNumber, undefined, { numeric: true, sensitivity: 'base' }))
      .map((entry) => [
        entry.channelNumber,
        entry.source,
        entry.destination,
        entry.cableType,
        entry.signalType,
        entry.notes
      ])
  ];
  return `\uFEFF${rows.map((row) => row.map(escapeCsv).join(',')).join('\r\n')}\r\n`;
}

export function parsePatchCsv(csv: string): PatchEntry[] {
  const text = csv.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === ',' && !quoted) {
      record.push(field);
      field = '';
    } else if (character === '\n' && !quoted) {
      record.push(field);
      if (record.some((value) => value.length > 0)) records.push(record);
      record = [];
      field = '';
    } else {
      field += character;
    }
  }

  if (quoted) throw new Error('CSV contains an unterminated quoted field');
  record.push(field);
  if (record.some((value) => value.length > 0)) records.push(record);
  if (records.length < 2) throw new Error('CSV must include a header row and at least one patch row');

  const normalizedHeaders = records[0].map((value) => value.trim().toLowerCase());
  const index = (name: string) => normalizedHeaders.indexOf(name);
  const patchNumberIndex = ['patch #', 'patch number', 'channel'].map(index).find((columnIndex) => columnIndex >= 0) ?? -1;
  const fromIndex = ['from', 'source'].map(index).find((columnIndex) => columnIndex >= 0) ?? -1;
  const toIndex = ['to', 'destination'].map(index).find((columnIndex) => columnIndex >= 0) ?? -1;
  const missing = [
    ...(patchNumberIndex < 0 ? ['Patch #'] : []),
    ...(fromIndex < 0 ? ['From'] : []),
    ...(toIndex < 0 ? ['To'] : []),
    ...(['cable type', 'signal type'].filter((header) => index(header) < 0))
  ];
  if (missing.length > 0) throw new Error(`CSV is missing required columns: ${missing.join(', ')}`);

  return records.slice(1).map((values, rowIndex) => {
    const patchNumber = values[patchNumberIndex]?.trim() ?? '';
    if (!patchNumber || patchNumber.length > 32) throw new Error(`Row ${rowIndex + 2}: Patch # must contain 1 to 32 characters`);
    return {
      id: crypto.randomUUID(),
      channelNumber: patchNumber,
      source: values[fromIndex]?.trim() ?? '',
      destination: values[toIndex]?.trim() ?? '',
      cableType: values[index('cable type')]?.trim() ?? '',
      signalType: values[index('signal type')]?.trim() ?? '',
      notes: index('notes') >= 0 ? values[index('notes')]?.trim() ?? '' : ''
    };
  });
}
