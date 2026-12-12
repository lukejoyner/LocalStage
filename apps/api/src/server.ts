import 'dotenv/config';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import Database from 'better-sqlite3';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { getCableTypeKey, type CableColorMap, type CanvasArea, type Project } from '@stageplot/shared';
import { createStagePlotPdf } from './export/pdfExport.js';
import { createPatchCsv, parsePatchCsv } from './export/csvExport.js';

const app = express();
const port = Number(process.env.PORT ?? 4000);
const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:5173';
const databasePath = resolve(process.env.DATABASE_PATH ?? './data/stageplot.db');
mkdirSync(dirname(databasePath), { recursive: true });

const db = new Database(databasePath);
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    venue TEXT NOT NULL DEFAULT '',
    date TEXT NOT NULL DEFAULT '',
    client TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    logo_data_url TEXT NOT NULL DEFAULT '',
    areas_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS equipment (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    equipment_type TEXT NOT NULL,
    manufacturer TEXT NOT NULL DEFAULT '',
    model TEXT NOT NULL DEFAULT '',
    position_x REAL NOT NULL,
    position_y REAL NOT NULL,
    rotation REAL NOT NULL DEFAULT 0,
    input_side TEXT NOT NULL DEFAULT 'left',
    output_side TEXT NOT NULL DEFAULT 'right',
    width REAL NOT NULL,
    height REAL NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    image_data_url TEXT NOT NULL DEFAULT '',
    FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS connectors (
    id TEXT PRIMARY KEY,
    equipment_id TEXT NOT NULL,
    label TEXT NOT NULL,
    connector_type TEXT NOT NULL,
    direction TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'standard',
    trunk_channels INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY(equipment_id) REFERENCES equipment(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS connections (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    source_equipment TEXT NOT NULL,
    source_connector TEXT NOT NULL,
    destination_equipment TEXT NOT NULL,
    destination_connector TEXT NOT NULL,
    cable_type TEXT NOT NULL DEFAULT '',
    signal_type TEXT NOT NULL DEFAULT '',
    label TEXT NOT NULL DEFAULT '',
    FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS patch_entries (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    channel_number INTEGER NOT NULL,
    -- Preserve exact patch IDs such as "A1" and "001" alongside the legacy numeric column.
    patch_number TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL,
    destination TEXT NOT NULL,
    cable_type TEXT NOT NULL DEFAULT '',
    signal_type TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS project_versions (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    snapshot TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE
  );
`);

db.prepare("DELETE FROM projects WHERE id = ''").run();

const patchEntryColumns = db.prepare('PRAGMA table_info(patch_entries)').all() as Array<{ name: string }>;
if (!patchEntryColumns.some((column) => column.name === 'patch_number')) {
  db.transaction(() => {
    db.exec("ALTER TABLE patch_entries ADD COLUMN patch_number TEXT NOT NULL DEFAULT ''");
    db.exec('UPDATE patch_entries SET patch_number = CAST(channel_number AS TEXT)');
  })();
}

const equipmentColumns = db.prepare('PRAGMA table_info(equipment)').all() as Array<{ name: string }>;
if (!equipmentColumns.some((column) => column.name === 'image_data_url')) {
  db.exec("ALTER TABLE equipment ADD COLUMN image_data_url TEXT NOT NULL DEFAULT ''");
}
if (!equipmentColumns.some((column) => column.name === 'input_side')) {
  db.exec("ALTER TABLE equipment ADD COLUMN input_side TEXT NOT NULL DEFAULT 'left'");
}
if (!equipmentColumns.some((column) => column.name === 'output_side')) {
  db.exec("ALTER TABLE equipment ADD COLUMN output_side TEXT NOT NULL DEFAULT 'right'");
}

const connectorColumns = db.prepare('PRAGMA table_info(connectors)').all() as Array<{ name: string }>;
if (!connectorColumns.some((column) => column.name === 'kind')) {
  db.exec("ALTER TABLE connectors ADD COLUMN kind TEXT NOT NULL DEFAULT 'standard'");
}
if (!connectorColumns.some((column) => column.name === 'trunk_channels')) {
  db.exec('ALTER TABLE connectors ADD COLUMN trunk_channels INTEGER NOT NULL DEFAULT 0');
}

const projectColumns = db.prepare('PRAGMA table_info(projects)').all() as Array<{ name: string }>;
if (!projectColumns.some((column) => column.name === 'logo_data_url')) {
  db.exec("ALTER TABLE projects ADD COLUMN logo_data_url TEXT NOT NULL DEFAULT ''");
}
if (!projectColumns.some((column) => column.name === 'areas_json')) {
  db.exec("ALTER TABLE projects ADD COLUMN areas_json TEXT NOT NULL DEFAULT '[]'");
}

app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors({ origin: webOrigin }));
app.use(express.text({ type: 'text/csv', limit: '10mb' }));
app.use(express.json({ limit: '10mb' }));

const connectorSchema = z.object({
  id: z.string(),
  equipmentId: z.string(),
  label: z.string(),
  connectorType: z.string(),
  direction: z.enum(['input', 'output', 'bidirectional']),
  kind: z.enum(['standard', 'trunk']).default('standard'),
  trunkChannels: z.number().int().min(0).max(256).default(0)
});

const equipmentSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.enum(['Audio', 'Video', 'Lighting', 'Network']),
  equipmentType: z.string(),
  manufacturer: z.string().default(''),
  model: z.string().default(''),
  positionX: z.number(),
  positionY: z.number(),
  rotation: z.number().default(0),
  inputSide: z.enum(['left', 'right']).default('left'),
  outputSide: z.enum(['left', 'right']).default('right'),
  width: z.number().positive(),
  height: z.number().positive(),
  notes: z.string().default(''),
  imageDataUrl: z.string().default(''),
  connectors: z.array(connectorSchema).default([])
});

const projectSchema = z.object({
  id: z.preprocess((value) => typeof value === 'string' && value.trim() ? value : undefined, z.string().optional()),
  name: z.string().min(1),
  venue: z.string().default(''),
  date: z.string().default(''),
  client: z.string().default(''),
  notes: z.string().default(''),
  logoDataUrl: z.string().default(''),
  areas: z.array(z.object({
    id: z.string(),
    label: z.string().default(''),
    positionX: z.number(),
    positionY: z.number(),
    width: z.number().positive(),
    height: z.number().positive(),
    lineStyle: z.enum(['solid', 'dashed']).default('solid')
  })).default([]),
  equipment: z.array(equipmentSchema).default([]),
  connections: z.array(z.object({
    id: z.string(),
    sourceEquipment: z.string(),
    sourceConnector: z.string(),
    destinationEquipment: z.string(),
    destinationConnector: z.string(),
    cableType: z.string().default(''),
    signalType: z.string().default(''),
    label: z.string().default('')
  })).default([]),
  patchEntries: z.array(z.object({
    id: z.string(),
    channelNumber: z.union([
      z.string().max(32),
      z.number().int().transform(String)
    ]),
    source: z.string(),
    destination: z.string(),
    cableType: z.string().default(''),
    signalType: z.string().default(''),
    notes: z.string().default('')
  })).default([])
});

function getProject(id: string): Project | undefined {
  const row = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as any;
  if (!row) return undefined;

  const equipmentRows = db.prepare('SELECT * FROM equipment WHERE project_id = ?').all(id) as any[];
  const equipment = equipmentRows.map((item) => {
    const connectorRows = db.prepare('SELECT * FROM connectors WHERE equipment_id = ?').all(item.id) as any[];
    return {
      id: item.id,
      name: item.name,
      category: item.category,
      equipmentType: item.equipment_type,
      manufacturer: item.manufacturer,
      model: item.model,
      positionX: item.position_x,
      positionY: item.position_y,
      rotation: item.rotation,
      inputSide: item.input_side || 'left',
      outputSide: item.output_side || 'right',
      width: item.width,
      height: item.height,
      notes: item.notes,
      imageDataUrl: item.image_data_url || '',
      connectors: connectorRows.map((connector) => ({
        id: connector.id,
        equipmentId: connector.equipment_id,
        label: connector.label,
        connectorType: connector.connector_type,
        direction: connector.direction,
        kind: connector.kind || 'standard',
        trunkChannels: connector.trunk_channels || 0
      }))
    };
  });

  const connectionRows = db.prepare('SELECT * FROM connections WHERE project_id = ?').all(id) as any[];
  const patchRows = db.prepare('SELECT * FROM patch_entries WHERE project_id = ?').all(id) as any[];
  const areas = JSON.parse(row.areas_json || '[]') as CanvasArea[];

  return {
    id: row.id,
    name: row.name,
    venue: row.venue,
    date: row.date,
    client: row.client,
    notes: row.notes,
    logoDataUrl: row.logo_data_url || '',
    areas,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    equipment,
    connections: connectionRows.map((item) => ({
      id: item.id,
      sourceEquipment: item.source_equipment,
      sourceConnector: item.source_connector,
      destinationEquipment: item.destination_equipment,
      destinationConnector: item.destination_connector,
      cableType: item.cable_type,
      signalType: item.signal_type,
      label: item.label
    })),
    patchEntries: patchRows.map((item) => ({
      id: item.id,
      channelNumber: String(item.patch_number ?? item.channel_number),
      source: item.source,
      destination: item.destination,
      cableType: item.cable_type,
      signalType: item.signal_type,
      notes: item.notes
    }))
  };
}

function normalizeConnectorType(value: string): string {
  const type = value.trim().toUpperCase();
  if (/^XLR-?[345]?$/i.test(type) || /^(XLR3|XLR5)$/.test(type)) return 'XLR';
  if (/^(ETHERCON|ETHERNET|RJ45|CAT[56]?)$/.test(type)) return 'ETHERNET';
  if (/^(SDI|BNC|12G-SDI|3G-SDI)$/.test(type)) return 'SDI';
  if (/^(AES|AES3|AES\/EBU)$/.test(type)) return 'AES';
  if (/^(DMX|XLR5|DMX512)$/.test(type)) return 'DMX';
  if (/^(HDMI|DISPLAYPORT|DP)$/.test(type)) return 'VIDEO';
  return type;
}

function validateConnectionCompatibility(project: z.infer<typeof projectSchema>, connection: z.infer<typeof projectSchema>['connections'][number]): void {
  const sourceEquipment = project.equipment.find((item) => item.id === connection.sourceEquipment);
  const destinationEquipment = project.equipment.find((item) => item.id === connection.destinationEquipment);
  const source = sourceEquipment?.connectors.find((connector) => connector.id === connection.sourceConnector);
  const destination = destinationEquipment?.connectors.find((connector) => connector.id === connection.destinationConnector);
  if (!source || !destination) throw new Error('Connection references an unknown connector');

  if (source.kind === 'trunk' || destination.kind === 'trunk') {
    if (source.kind !== 'trunk' || destination.kind !== 'trunk') {
      throw new Error(`Trunk connector "${source.label}" cannot patch to a standard connector`);
    }
    if (normalizeConnectorType(source.connectorType) !== normalizeConnectorType(destination.connectorType)) {
      throw new Error(`Trunk type mismatch: ${source.connectorType} cannot patch to ${destination.connectorType}`);
    }
    return;
  }

  if (normalizeConnectorType(source.connectorType) !== normalizeConnectorType(destination.connectorType)) {
    throw new Error(`Connector mismatch: ${source.connectorType} cannot patch to ${destination.connectorType}`);
  }
}

function saveProject(input: z.infer<typeof projectSchema>): Project {
  const now = new Date().toISOString();
  const id = input.id?.trim() ? input.id : randomUUID();
  const existing = db.prepare('SELECT id FROM projects WHERE id = ?').get(id);
  const project = { ...input, id };

  const transaction = db.transaction(() => {
    if (existing) {
      db.prepare(`UPDATE projects SET name=?, venue=?, date=?, client=?, notes=?, logo_data_url=?, areas_json=?, updated_at=? WHERE id=?`)
        .run(project.name, project.venue, project.date, project.client, project.notes, project.logoDataUrl, JSON.stringify(project.areas), now, id);
      db.prepare('DELETE FROM equipment WHERE project_id = ?').run(id);
      db.prepare('DELETE FROM connections WHERE project_id = ?').run(id);
      db.prepare('DELETE FROM patch_entries WHERE project_id = ?').run(id);
    } else {
      db.prepare(`INSERT INTO projects (id, name, venue, date, client, notes, logo_data_url, areas_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(id, project.name, project.venue, project.date, project.client, project.notes, project.logoDataUrl, JSON.stringify(project.areas), now, now);
    }

    for (const item of project.equipment) {
      db.prepare(`INSERT INTO equipment
        (id, project_id, name, category, equipment_type, manufacturer, model, position_x, position_y, rotation, input_side, output_side, width, height, notes, image_data_url)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
          item.id, id, item.name, item.category, item.equipmentType, item.manufacturer, item.model,
          item.positionX, item.positionY, item.rotation, item.inputSide, item.outputSide,
          item.width, item.height, item.notes, item.imageDataUrl
        );
      for (const connector of item.connectors) {
        db.prepare(`INSERT INTO connectors (id, equipment_id, label, connector_type, direction, kind, trunk_channels)
          VALUES (?, ?, ?, ?, ?, ?, ?)`).run(connector.id, item.id, connector.label, connector.connectorType, connector.direction, connector.kind, connector.trunkChannels);
      }
    }

    for (const connection of project.connections) {
      validateConnectionCompatibility(project, connection);
      db.prepare(`INSERT INTO connections
        (id, project_id, source_equipment, source_connector, destination_equipment, destination_connector, cable_type, signal_type, label)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
          connection.id, id, connection.sourceEquipment, connection.sourceConnector,
          connection.destinationEquipment, connection.destinationConnector, connection.cableType,
          connection.signalType, connection.label
        );
    }

    for (const patch of project.patchEntries) {
      db.prepare(`INSERT INTO patch_entries
        (id, project_id, channel_number, patch_number, source, destination, cable_type, signal_type, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
          patch.id, id, patch.channelNumber, patch.channelNumber, patch.source, patch.destination,
          patch.cableType, patch.signalType, patch.notes
        );
    }

    db.prepare('INSERT INTO project_versions (id, project_id, snapshot, created_at) VALUES (?, ?, ?, ?)')
      .run(randomUUID(), id, JSON.stringify(project), now);
  });

  transaction();
  return getProject(id)!;
}

app.get('/api/v1/health', (_request, response) => response.json({ status: 'ok' }));

app.get('/api/v1/projects', (_request, response) => {
  const rows = db.prepare('SELECT id, name, venue, date, client, updated_at FROM projects ORDER BY updated_at DESC').all();
  response.json(rows);
});

app.post('/api/v1/projects/:id/duplicate', (request, response) => {
  const source = getProject(request.params.id);
  if (!source) return response.status(404).json({ error: 'Project not found' });

  const equipmentIdMap = new Map<string, string>();
  const equipment = source.equipment.map((item) => {
    const nextId = randomUUID();
    equipmentIdMap.set(item.id, nextId);
    return {
      ...item,
      id: nextId,
      imageDataUrl: item.imageDataUrl ?? '',
      connectors: item.connectors.map((connector) => ({
        ...connector,
        id: randomUUID(),
        equipmentId: nextId,
        kind: connector.kind ?? 'standard',
        trunkChannels: connector.trunkChannels ?? 0
      }))
    };
  });

  const connectorIdMap = new Map<string, string>();
  for (const item of equipment) {
    for (const connector of item.connectors) {
      connectorIdMap.set(`${item.id}:${connector.label}:${connector.connectorType}`, connector.id);
    }
  }
  for (const item of source.equipment) {
    const nextEquipmentId = equipmentIdMap.get(item.id);
    const nextItem = equipment.find((candidate) => candidate.id === nextEquipmentId);
    item.connectors.forEach((connector, index) => {
      const nextConnector = nextItem?.connectors[index];
      if (nextConnector) connectorIdMap.set(connector.id, nextConnector.id);
    });
  }

  const connections = source.connections.map((connection) => {
    const sourceEquipmentId = equipmentIdMap.get(connection.sourceEquipment) ?? connection.sourceEquipment;
    const destinationEquipmentId = equipmentIdMap.get(connection.destinationEquipment) ?? connection.destinationEquipment;
    const sourceEquipment = equipment.find((item) => item.id === sourceEquipmentId);
    const destinationEquipment = equipment.find((item) => item.id === destinationEquipmentId);
    const sourceConnector = sourceEquipment?.connectors.find((connector) => connector.id === connectorIdMap.get(connection.sourceConnector));
    const destinationConnector = destinationEquipment?.connectors.find((connector) => connector.id === connectorIdMap.get(connection.destinationConnector));
    return {
      ...connection,
      id: randomUUID(),
      sourceEquipment: sourceEquipmentId,
      sourceConnector: sourceConnector?.id ?? connection.sourceConnector,
      destinationEquipment: destinationEquipmentId,
      destinationConnector: destinationConnector?.id ?? connection.destinationConnector
    };
  });

  const duplicated = saveProject({
    ...source,
    logoDataUrl: source.logoDataUrl ?? '',
    id: undefined,
    name: `${source.name} (Copy)`,
    equipment,
    connections,
    patchEntries: source.patchEntries.map((entry) => ({ ...entry, id: randomUUID() }))
  });
  return response.status(201).json(duplicated);
});

app.post('/api/v1/projects', (request, response) => {
  const parsed = projectSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: 'Invalid project', issues: parsed.error.issues });
  try {
    const saved = saveProject(parsed.data);
    return response.status(201).json(saved);
  } catch (error) {
    return response.status(400).json({ error: error instanceof Error ? error.message : 'Invalid connection' });
  }
});

app.get('/api/v1/projects/:id/csv', (request, response) => {
  const project = getProject(request.params.id);
  if (!project) return response.status(404).json({ error: 'Project not found' });
  response.setHeader('Content-Type', 'text/csv; charset=utf-8');
  response.setHeader('Content-Disposition', `attachment; filename="${project.name.replace(/[^a-z0-9-_ ]/gi, '_')}-patch.csv"`);
  return response.send(createPatchCsv(project.patchEntries));
});

app.post('/api/v1/projects/:id/patch-import', (request, response) => {
  const project = getProject(request.params.id);
  if (!project) return response.status(404).json({ error: 'Project not found' });
  if (typeof request.body !== 'string') return response.status(400).json({ error: 'CSV text is required' });

  try {
    const entries = parsePatchCsv(request.body);
    const patchNumbers = entries.map((entry) => entry.channelNumber.trim().toUpperCase());
    if (new Set(patchNumbers).size !== patchNumbers.length) {
      return response.status(400).json({ error: 'Patch import contains duplicate patch numbers' });
    }
    const missing = entries.findIndex((entry) => !entry.source.trim() || !entry.destination.trim());
    if (missing >= 0) {
      return response.status(400).json({ error: `Row ${missing + 2}: from and to are required` });
    }

    const transaction = db.transaction(() => {
      db.prepare('DELETE FROM patch_entries WHERE project_id = ?').run(project.id);
      for (const patch of entries) {
        db.prepare(`INSERT INTO patch_entries
          (id, project_id, channel_number, patch_number, source, destination, cable_type, signal_type, notes)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
            patch.id, project.id, patch.channelNumber, patch.channelNumber, patch.source, patch.destination,
            patch.cableType, patch.signalType, patch.notes
          );
      }
    });
    transaction();
    return response.json(getProject(project.id));
  } catch (error) {
    return response.status(400).json({ error: error instanceof Error ? error.message : 'Invalid CSV' });
  }
});

function parseCableColorMap(value: unknown): CableColorMap | null {
  if (typeof value !== 'string' || value.length > 8192) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;

  const entries = Object.entries(parsed);
  if (entries.length > 64) return null;
  const colors: CableColorMap = {};
  for (const [type, color] of entries) {
    if (!type.trim() || type.length > 128 || typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) {
      return null;
    }
    const key = getCableTypeKey(type);
    if (Object.prototype.hasOwnProperty.call(colors, key)) return null;
    colors[key] = color;
  }
  return colors;
}

app.get('/api/v1/projects/:id/pdf', async (request, response, next) => {
  try {
    const project = getProject(request.params.id);
    if (!project) return response.status(404).json({ error: 'Project not found' });
    const minimumLaneSpacing = request.query.minimumLaneSpacing === undefined ? 12 : Number(request.query.minimumLaneSpacing);
    const lineWeight = request.query.lineWeight === undefined ? 1.5 : Number(request.query.lineWeight);
    const cableColors = request.query.cableColors === undefined ? {} : parseCableColorMap(request.query.cableColors);
    if (!Number.isFinite(minimumLaneSpacing) || minimumLaneSpacing < 4 || minimumLaneSpacing > 32 ||
      !Number.isFinite(lineWeight) || lineWeight < 0.5 || lineWeight > 3) {
      return response.status(400).json({ error: 'Invalid cable style settings' });
    }
    if (cableColors === null) return response.status(400).json({ error: 'Invalid cable colors' });
    const pdf = await createStagePlotPdf(project, {
      showNodeLabels: request.query.showNodeLabels !== 'false',
      minimumLaneSpacing,
      lineWeight,
      cableColors
    });
    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader('Content-Disposition', `attachment; filename="${project.name.replace(/[^a-z0-9-_ ]/gi, '_')}.pdf"`);
    return response.send(pdf);
  } catch (error) {
    return next(error);
  }
});

app.get('/api/v1/projects/:id', (request, response) => {
  const project = getProject(request.params.id);
  if (!project) return response.status(404).json({ error: 'Project not found' });
  return response.json(project);
});

app.put('/api/v1/projects/:id', (request, response) => {
  const parsed = projectSchema.safeParse({ ...request.body, id: request.params.id });
  if (!parsed.success) return response.status(400).json({ error: 'Invalid project', issues: parsed.error.issues });
  try {
    return response.json(saveProject(parsed.data));
  } catch (error) {
    return response.status(400).json({ error: error instanceof Error ? error.message : 'Invalid connection' });
  }
});

const webDirectoryCandidates = [
  process.env.STAGEPLOT_WEB_DIR,
  resolve(dirname(fileURLToPath(import.meta.url)), '../../web/dist'),
  resolve(process.cwd(), 'apps/web/dist'),
  resolve(process.cwd(), 'web/dist')
].filter((path): path is string => Boolean(path));
const webDirectory = webDirectoryCandidates.find((path) => existsSync(resolve(path, 'index.html')));

if (webDirectory) {
  app.use(express.static(webDirectory, { etag: true, lastModified: true }));
  app.use((request, response, next) => {
    if (request.method === 'GET' && !request.path.startsWith('/api/') && request.accepts('html')) {
      return response.sendFile(resolve(webDirectory, 'index.html'));
    }
    return next();
  });
}

app.delete('/api/v1/projects/:id', (request, response) => {
  const result = db.prepare('DELETE FROM projects WHERE id = ?').run(request.params.id);
  if (result.changes === 0) return response.status(404).json({ error: 'Project not found' });
  return response.status(204).send();
});

app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
  console.error(error);
  response.status(500).json({ error: 'Internal server error' });
});

app.listen(port, () => {
  console.log(`Local Stage API listening on http://localhost:${port}`);
});
