import type {
  CanvasArea,
  Connection,
  Connector,
  ConnectorDirection,
  ConnectorKind,
  ConnectorSide,
  Equipment,
  EquipmentCategory,
  PatchEntry,
  Project
} from '@stageplot/shared';

const projectFileFormat = 'stageplot-project';
const projectFileVersion = 1;
const equipmentCategories: EquipmentCategory[] = ['Audio', 'Video', 'Lighting', 'Network'];
const connectorDirections: ConnectorDirection[] = ['input', 'output', 'bidirectional'];
const connectorKinds: ConnectorKind[] = ['standard', 'trunk'];
const connectorSides: ConnectorSide[] = ['left', 'right'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalid(path: string, reason = 'is invalid'): never {
  throw new Error(`Project file ${path} ${reason}.`);
}

function stringField(value: unknown, path: string): string {
  if (typeof value !== 'string') invalid(path, 'must be a string');
  return value;
}

function numberField(value: unknown, path: string, minimum?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || (minimum !== undefined && value < minimum)) {
    invalid(path, 'must be a valid number');
  }
  return value;
}

function positiveNumberField(value: unknown, path: string): number {
  const number = numberField(value, path);
  if (number <= 0) invalid(path, 'must be greater than zero');
  return number;
}

function parseConnector(value: unknown, path: string): Connector {
  if (!isRecord(value)) invalid(path);
  const direction = stringField(value.direction, `${path}.direction`);
  if (!connectorDirections.includes(direction as ConnectorDirection)) invalid(`${path}.direction`);
  const kind = value.kind === undefined ? undefined : stringField(value.kind, `${path}.kind`);
  if (kind !== undefined && !connectorKinds.includes(kind as ConnectorKind)) invalid(`${path}.kind`);
  const trunkChannels = value.trunkChannels === undefined
    ? undefined
    : numberField(value.trunkChannels, `${path}.trunkChannels`, 0);
  if (trunkChannels !== undefined && (!Number.isInteger(trunkChannels) || trunkChannels > 256)) {
    invalid(`${path}.trunkChannels`);
  }
  return {
    id: stringField(value.id, `${path}.id`),
    equipmentId: stringField(value.equipmentId, `${path}.equipmentId`),
    label: stringField(value.label, `${path}.label`),
    connectorType: stringField(value.connectorType, `${path}.connectorType`),
    direction: direction as ConnectorDirection,
    ...(kind === undefined ? {} : { kind: kind as ConnectorKind }),
    ...(trunkChannels === undefined ? {} : { trunkChannels })
  };
}

function parseEquipment(value: unknown, path: string): Equipment {
  if (!isRecord(value)) invalid(path);
  const category = stringField(value.category, `${path}.category`);
  if (!equipmentCategories.includes(category as EquipmentCategory)) invalid(`${path}.category`);
  if (!Array.isArray(value.connectors)) invalid(`${path}.connectors`, 'must be an array');
  const imageDataUrl = value.imageDataUrl === undefined ? '' : stringField(value.imageDataUrl, `${path}.imageDataUrl`);
  const inputSide = value.inputSide === undefined ? 'left' : stringField(value.inputSide, `${path}.inputSide`);
  const outputSide = value.outputSide === undefined ? 'right' : stringField(value.outputSide, `${path}.outputSide`);
  if (!connectorSides.includes(inputSide as ConnectorSide)) invalid(`${path}.inputSide`);
  if (!connectorSides.includes(outputSide as ConnectorSide)) invalid(`${path}.outputSide`);
  return {
    id: stringField(value.id, `${path}.id`),
    name: stringField(value.name, `${path}.name`),
    category: category as EquipmentCategory,
    equipmentType: stringField(value.equipmentType, `${path}.equipmentType`),
    manufacturer: stringField(value.manufacturer, `${path}.manufacturer`),
    model: stringField(value.model, `${path}.model`),
    positionX: numberField(value.positionX, `${path}.positionX`),
    positionY: numberField(value.positionY, `${path}.positionY`),
    rotation: numberField(value.rotation, `${path}.rotation`),
    inputSide: inputSide as ConnectorSide,
    outputSide: outputSide as ConnectorSide,
    width: positiveNumberField(value.width, `${path}.width`),
    height: positiveNumberField(value.height, `${path}.height`),
    notes: stringField(value.notes, `${path}.notes`),
    imageDataUrl,
    connectors: value.connectors.map((connector, index) => parseConnector(connector, `${path}.connectors[${index}]`))
  };
}

function parseConnection(value: unknown, path: string): Connection {
  if (!isRecord(value)) invalid(path);
  return {
    id: stringField(value.id, `${path}.id`),
    sourceEquipment: stringField(value.sourceEquipment, `${path}.sourceEquipment`),
    sourceConnector: stringField(value.sourceConnector, `${path}.sourceConnector`),
    destinationEquipment: stringField(value.destinationEquipment, `${path}.destinationEquipment`),
    destinationConnector: stringField(value.destinationConnector, `${path}.destinationConnector`),
    cableType: stringField(value.cableType, `${path}.cableType`),
    signalType: stringField(value.signalType, `${path}.signalType`),
    label: stringField(value.label, `${path}.label`)
  };
}

function parseArea(value: unknown, path: string): CanvasArea {
  if (!isRecord(value)) invalid(path);
  const lineStyle = stringField(value.lineStyle, `${path}.lineStyle`);
  if (lineStyle !== 'solid' && lineStyle !== 'dashed') invalid(`${path}.lineStyle`);
  return {
    id: stringField(value.id, `${path}.id`),
    label: stringField(value.label, `${path}.label`),
    positionX: numberField(value.positionX, `${path}.positionX`),
    positionY: numberField(value.positionY, `${path}.positionY`),
    width: positiveNumberField(value.width, `${path}.width`),
    height: positiveNumberField(value.height, `${path}.height`),
    lineStyle
  };
}

function parsePatchEntry(value: unknown, path: string): PatchEntry {
  if (!isRecord(value)) invalid(path);
  const patchNumber = typeof value.channelNumber === 'number'
    ? Number.isSafeInteger(value.channelNumber) ? String(value.channelNumber) : invalid(`${path}.channelNumber`)
    : stringField(value.channelNumber, `${path}.channelNumber`);
  if (patchNumber.length > 32) invalid(`${path}.channelNumber`, 'cannot exceed 32 characters');
  return {
    id: stringField(value.id, `${path}.id`),
    channelNumber: patchNumber,
    source: stringField(value.source, `${path}.source`),
    destination: stringField(value.destination, `${path}.destination`),
    cableType: stringField(value.cableType, `${path}.cableType`),
    signalType: stringField(value.signalType, `${path}.signalType`),
    notes: stringField(value.notes, `${path}.notes`)
  };
}

export function createProjectFile(project: Project): string {
  return JSON.stringify({
    format: projectFileFormat,
    version: projectFileVersion,
    exportedAt: new Date().toISOString(),
    project: {
      ...project,
      id: '',
      createdAt: undefined,
      updatedAt: undefined
    }
  }, null, 2);
}

export function parseProjectFile(contents: string): Project {
  let value: unknown;
  try {
    value = JSON.parse(contents) as unknown;
  } catch {
    throw new Error('Project file is not valid JSON.');
  }

  if (!isRecord(value) || value.format !== projectFileFormat) {
    throw new Error('This file is not a Local Stage project export.');
  }
  if (value.version !== projectFileVersion) {
    throw new Error(`Unsupported Local Stage project file version: ${String(value.version)}.`);
  }
  if (!isRecord(value.project)) invalid('project');
  const source = value.project;

  const equipment = Array.isArray(source.equipment)
    ? source.equipment.map((item, index) => parseEquipment(item, `project.equipment[${index}]`))
    : invalid('project.equipment', 'must be an array');
  const areas = source.areas === undefined
    ? []
    : Array.isArray(source.areas)
      ? source.areas.map((item, index) => parseArea(item, `project.areas[${index}]`))
      : invalid('project.areas', 'must be an array');
  const connections = Array.isArray(source.connections)
    ? source.connections.map((item, index) => parseConnection(item, `project.connections[${index}]`))
    : invalid('project.connections', 'must be an array');
  const patchEntries = Array.isArray(source.patchEntries)
    ? source.patchEntries.map((item, index) => parsePatchEntry(item, `project.patchEntries[${index}]`))
    : invalid('project.patchEntries', 'must be an array');
  const project: Project = {
    id: '',
    name: stringField(source.name, 'project.name'),
    venue: stringField(source.venue, 'project.venue'),
    date: stringField(source.date, 'project.date'),
    client: stringField(source.client, 'project.client'),
    notes: stringField(source.notes, 'project.notes'),
    logoDataUrl: source.logoDataUrl === undefined ? '' : stringField(source.logoDataUrl, 'project.logoDataUrl'),
    equipment,
    areas,
    connections,
    patchEntries
  };

  const equipmentById = new Map(project.equipment.map((item) => [item.id, item]));
  if (equipmentById.size !== project.equipment.length) invalid('project.equipment', 'contains duplicate IDs');
  const areaIds = new Set(project.areas.map((area) => area.id));
  if (project.areas.some((area) => equipmentById.has(area.id)) || areaIds.size !== project.areas.length) {
    invalid('project.areas', 'contains duplicate node IDs');
  }
  for (const [index, connection] of project.connections.entries()) {
    const sourceEquipment = equipmentById.get(connection.sourceEquipment);
    const destinationEquipment = equipmentById.get(connection.destinationEquipment);
    if (!sourceEquipment?.connectors.some((connector) => connector.id === connection.sourceConnector) ||
      !destinationEquipment?.connectors.some((connector) => connector.id === connection.destinationConnector)) {
      invalid(`project.connections[${index}]`, 'references an unknown equipment connector');
    }
  }

  return project;
}
