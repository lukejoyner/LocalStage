export type EquipmentCategory = 'Audio' | 'Video' | 'Lighting' | 'Network';

export type ConnectorDirection = 'input' | 'output' | 'bidirectional';
export type ConnectorKind = 'standard' | 'trunk';

export interface Connector {
  id: string;
  equipmentId: string;
  label: string;
  connectorType: string;
  direction: ConnectorDirection;
  kind?: ConnectorKind;
  trunkChannels?: number;
}

export interface Equipment {
  id: string;
  name: string;
  category: EquipmentCategory;
  equipmentType: string;
  manufacturer: string;
  model: string;
  positionX: number;
  positionY: number;
  rotation: number;
  width: number;
  height: number;
  notes: string;
  imageDataUrl?: string;
  connectors: Connector[];
}

export interface Connection {
  id: string;
  sourceEquipment: string;
  sourceConnector: string;
  destinationEquipment: string;
  destinationConnector: string;
  cableType: string;
  signalType: string;
  label: string;
}

export interface PatchEntry {
  id: string;
  channelNumber: number;
  source: string;
  destination: string;
  cableType: string;
  signalType: string;
  notes: string;
}

export interface Project {
  id: string;
  name: string;
  venue: string;
  date: string;
  client: string;
  notes: string;
  logoDataUrl?: string;
  equipment: Equipment[];
  connections: Connection[];
  patchEntries: PatchEntry[];
  updatedAt?: string;
  createdAt?: string;
}

export interface EquipmentTemplate {
  equipmentType: string;
  name: string;
  category: EquipmentCategory;
  manufacturer: string;
  model: string;
  width: number;
  height: number;
  imageDataUrl?: string;
  connectors: Array<Omit<Connector, 'id' | 'equipmentId'>>;
}

export const EQUIPMENT_CATALOG: EquipmentTemplate[] = [
  { equipmentType: 'mixing-console', name: 'Mixing Console', category: 'Audio', manufacturer: '', model: '', width: 180, height: 90, connectors: [{ label: 'Network', connectorType: 'Ethernet', direction: 'bidirectional' }, { label: 'Audio Out', connectorType: 'MADI', direction: 'output' }] },
  { equipmentType: 'stage-box', name: 'Stage Box', category: 'Audio', manufacturer: '', model: '', width: 130, height: 80, connectors: [{ label: 'Input 1', connectorType: 'XLR', direction: 'input' }, { label: 'Output', connectorType: 'EtherCON', direction: 'output' }] },
  { equipmentType: 'microphone', name: 'Microphone', category: 'Audio', manufacturer: '', model: '', width: 80, height: 60, connectors: [{ label: 'Mic', connectorType: 'XLR', direction: 'output' }] },
  { equipmentType: 'di-box', name: 'DI Box', category: 'Audio', manufacturer: '', model: '', width: 90, height: 60, connectors: [{ label: 'Input', connectorType: '1/4"', direction: 'input' }, { label: 'Output', connectorType: 'XLR', direction: 'output' }] },
  { equipmentType: 'speaker', name: 'Speaker', category: 'Audio', manufacturer: '', model: '', width: 90, height: 110, connectors: [{ label: 'Input', connectorType: 'NL4', direction: 'input' }] },
  { equipmentType: 'switcher', name: 'Video Switcher', category: 'Video', manufacturer: '', model: '', width: 170, height: 90, connectors: [{ label: 'Input', connectorType: 'SDI', direction: 'input' }, { label: 'Program', connectorType: 'SDI', direction: 'output' }] },
  { equipmentType: 'camera', name: 'Camera', category: 'Video', manufacturer: '', model: '', width: 100, height: 80, connectors: [{ label: 'Video', connectorType: 'SDI', direction: 'output' }] },
  { equipmentType: 'projector', name: 'Projector', category: 'Video', manufacturer: '', model: '', width: 130, height: 90, connectors: [{ label: 'Input', connectorType: 'HDMI', direction: 'input' }] },
  { equipmentType: 'lighting-console', name: 'Lighting Console', category: 'Lighting', manufacturer: '', model: '', width: 170, height: 90, connectors: [{ label: 'DMX Out', connectorType: 'XLR5', direction: 'output' }, { label: 'Network', connectorType: 'Ethernet', direction: 'bidirectional' }] },
  { equipmentType: 'moving-light', name: 'Moving Light', category: 'Lighting', manufacturer: '', model: '', width: 90, height: 90, connectors: [{ label: 'DMX', connectorType: 'XLR5', direction: 'input' }, { label: 'Power', connectorType: 'PowerCON', direction: 'input' }] },
  { equipmentType: 'switch', name: 'Network Switch', category: 'Network', manufacturer: '', model: '', width: 150, height: 75, connectors: [{ label: 'Port 1', connectorType: 'EtherCON', direction: 'bidirectional' }, { label: 'Port 2', connectorType: 'EtherCON', direction: 'bidirectional' }] },
  { equipmentType: 'router', name: 'Router', category: 'Network', manufacturer: '', model: '', width: 130, height: 75, connectors: [{ label: 'WAN', connectorType: 'Ethernet', direction: 'bidirectional' }, { label: 'LAN', connectorType: 'Ethernet', direction: 'bidirectional' }] }
];
