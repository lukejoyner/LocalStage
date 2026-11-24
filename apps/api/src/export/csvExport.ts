import type { PatchEntry } from '@stageplot/shared';

const headers = ['Channel', 'Source', 'Destination', 'Cable Type', 'Signal Type', 'Notes'];

function escapeCsv(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function createPatchCsv(entries: PatchEntry[]): string {
  const rows = [
    headers,
    ...[...entries]
      .sort((a, b) => a.channelNumber - b.channelNumber)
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
  const required = ['channel', 'source', 'destination', 'cable type', 'signal type'];
  const missing = required.filter((header) => !normalizedHeaders.includes(header));
  if (missing.length > 0) throw new Error(`CSV is missing required columns: ${missing.join(', ')}`);

  const index = (name: string) => normalizedHeaders.indexOf(name);
  return records.slice(1).map((values, rowIndex) => {
    const channel = Number(values[index('channel')]?.trim());
    if (!Number.isInteger(channel) || channel < 1) {
      throw new Error(`Row ${rowIndex + 2}: Channel must be a positive integer`);
    }
    return {
      id: crypto.randomUUID(),
      channelNumber: channel,
      source: values[index('source')]?.trim() ?? '',
      destination: values[index('destination')]?.trim() ?? '',
      cableType: values[index('cable type')]?.trim() ?? '',
      signalType: values[index('signal type')]?.trim() ?? '',
      notes: index('notes') >= 0 ? values[index('notes')]?.trim() ?? '' : ''
    };
  });
}
