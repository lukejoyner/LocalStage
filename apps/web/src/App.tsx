import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Background, BackgroundVariant, Controls, MiniMap, ReactFlow, type Edge, type Node, type OnNodesChange, type ReactFlowInstance } from '@xyflow/react';
import { FolderOpen, X } from 'lucide-react';
import {
  CABLE_COLOR_PALETTE,
  getCableColor,
  getCableTypeKey,
  getCableTypeLabel,
  getDefaultCableColor,
  routeOrthogonalConnections,
  type CableColorMap,
  type CanvasArea,
  type EquipmentTemplate
} from '@stageplot/shared';
import { EquipmentLibrary } from './components/EquipmentLibrary';
import { EquipmentNode } from './components/EquipmentNode';
import { AreaNode } from './components/AreaNode';
import { OrthogonalEdge } from './components/OrthogonalEdge';
import { PropertiesInspector } from './components/PropertiesInspector';
import { PatchEditor } from './components/PatchEditor';
import { Toolbar } from './components/Toolbar';
import { createEmptyProject, useEditorStore } from './stores/editorStore';
import { createProject, duplicateProject, getProject, listProjects, saveProject } from './services/projectApi';
import { createProjectFile, parseProjectFile } from './services/projectFile';

const nodeTypes = { equipment: EquipmentNode, area: AreaNode };
const edgeTypes = { orthogonal: OrthogonalEdge };
const nodeLabelsStorageKey = 'stageplot-show-node-labels';
const legacyConnectionLabelsStorageKey = 'stageplot-show-connection-labels';
const cableStyleStorageKey = 'stageplot-cable-style';
const defaultCableStyle = { minimumLaneSpacing: 12, lineWeight: 1.5, cableColors: {} };
const minimumAllowedLaneSpacing = 4;
const maximumAllowedLaneSpacing = 32;
const minimumAllowedLineWeight = 0.5;
const maximumAllowedLineWeight = 3;

interface CableStyleSettings {
  minimumLaneSpacing: number;
  lineWeight: number;
  cableColors: CableColorMap;
}

function readShowNodeLabels(): boolean {
  try {
    const savedValue = window.localStorage.getItem(nodeLabelsStorageKey);
    if (savedValue !== null) return savedValue !== 'false';

    const legacyValue = window.localStorage.getItem(legacyConnectionLabelsStorageKey);
    if (legacyValue !== null) {
      window.localStorage.setItem(nodeLabelsStorageKey, legacyValue);
      window.localStorage.removeItem(legacyConnectionLabelsStorageKey);
      return legacyValue !== 'false';
    }

    return true;
  } catch (error) {
    console.error('Could not read the node label preference', error);
    return true;
  }
}

function readCableStyle(): CableStyleSettings {
  try {
    const stored = window.localStorage.getItem(cableStyleStorageKey);
    if (!stored) return defaultCableStyle;
    const value: unknown = JSON.parse(stored);
    if (typeof value !== 'object' || value === null ||
      !('minimumLaneSpacing' in value) || !('lineWeight' in value) ||
      typeof value.minimumLaneSpacing !== 'number' || typeof value.lineWeight !== 'number') {
      throw new Error('Stored cable style settings are invalid.');
    }
    if (!Number.isFinite(value.minimumLaneSpacing) ||
      value.minimumLaneSpacing < minimumAllowedLaneSpacing ||
      value.minimumLaneSpacing > maximumAllowedLaneSpacing ||
      !Number.isFinite(value.lineWeight) ||
      value.lineWeight < minimumAllowedLineWeight ||
      value.lineWeight > maximumAllowedLineWeight) {
      throw new Error('Stored cable style settings are outside supported limits.');
    }
    const rawCableColors = 'cableColors' in value ? value.cableColors : {};
    if (typeof rawCableColors !== 'object' || rawCableColors === null || Array.isArray(rawCableColors)) {
      throw new Error('Stored cable colors are invalid.');
    }
    const cableColors: CableColorMap = {};
    for (const [type, color] of Object.entries(rawCableColors)) {
      if (!type || type.length > 128 || typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) {
        throw new Error('Stored cable colors are invalid.');
      }
      cableColors[type] = color;
    }
    return {
      minimumLaneSpacing: value.minimumLaneSpacing,
      lineWeight: value.lineWeight,
      cableColors
    };
  } catch (error) {
    console.error('Could not read the cable style settings', error);
    return defaultCableStyle;
  }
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

export default function App() {
  const {
    project,
    selectedEquipmentId,
    selectedAreaId,
    gridEnabled,
    setProject,
    addEquipment,
    updateEquipment,
    addArea,
    updateArea,
    selectEquipment,
    selectArea,
    selectConnection,
    addConnection,
    removeConnection,
    setSaving,
    undo,
    redo
  } = useEditorStore();
  const [openDialog, setOpenDialog] = useState(false);
  const [showNodeLabels, setShowNodeLabels] = useState(readShowNodeLabels);
  const [cableStyle, setCableStyle] = useState(readCableStyle);
  const reactFlowRef = useRef<ReactFlowInstance<Node, Edge> | null>(null);
  const projectFileInputRef = useRef<HTMLInputElement | null>(null);
  const clipboardRef = useRef<typeof project.equipment[number] | null>(null);
  const [patchEditorOpen, setPatchEditorOpen] = useState(false);
  const [projectList, setProjectList] = useState<Array<{ id: string; name: string; venue: string }>>([]);
  const [drawingArea, setDrawingArea] = useState(false);
  const [areaPreview, setAreaPreview] = useState<CanvasArea | null>(null);
  const areaDrawStart = useRef<{ pointerId: number; position: { x: number; y: number } } | null>(null);
  const equipmentNodeCache = useRef(new Map<string, Node>());

  const equipmentNodes = useMemo<Node[]>(() => {
    const equipmentIds = new Set(project.equipment.map((item) => item.id));
    for (const id of equipmentNodeCache.current.keys()) {
      if (!equipmentIds.has(id)) equipmentNodeCache.current.delete(id);
    }

    return project.equipment.map((item) => {
      const selected = item.id === selectedEquipmentId;
      const cachedNode = equipmentNodeCache.current.get(item.id);
      if (cachedNode?.data.equipment === item && cachedNode.selected === selected) return cachedNode;

      const node: Node = {
        id: item.id,
        type: 'equipment',
        position: { x: item.positionX, y: item.positionY },
        selected,
        data: { equipment: item },
        style: { width: item.width, height: item.height, borderRadius: 6, border: '1px solid #566170', background: '#20262e' },
        width: item.width,
        height: item.height,
        zIndex: selected ? 1000 : 1
      };
      equipmentNodeCache.current.set(item.id, node);
      return node;
    });
  }, [project.equipment, selectedEquipmentId]);

  const nodes = useMemo<Node[]>(() => [
    ...project.areas.map((area) => ({
      id: area.id,
      type: 'area',
      position: { x: area.positionX, y: area.positionY },
      selected: area.id === selectedAreaId,
      data: { area },
      width: area.width,
      height: area.height,
      zIndex: -1,
      dragHandle: '.area-node-label'
    })),
    ...(areaPreview ? [{
      id: 'area-drawing-preview',
      type: 'area',
      position: { x: areaPreview.positionX, y: areaPreview.positionY },
      data: { area: areaPreview, preview: true },
      width: Math.max(1, areaPreview.width),
      height: Math.max(1, areaPreview.height),
      zIndex: -1,
      selectable: false,
      draggable: false,
      connectable: false
    }] : []),
    ...equipmentNodes
  ], [project.areas, selectedAreaId, areaPreview, equipmentNodes]);

  const cableTypes = useMemo(() => {
    const labelsByKey = new Map<string, string>();
    for (const connection of project.connections) {
      const label = getCableTypeLabel(connection.cableType);
      const key = getCableTypeKey(label);
      if (!labelsByKey.has(key)) labelsByKey.set(key, label);
    }
    return [...labelsByKey.values()].sort((a, b) => a.localeCompare(b));
  }, [project.connections]);

  const connectionLanes = useMemo(() => {
    const equipmentById = new Map(project.equipment.map((item) => [item.id, item]));
    const routes = project.connections.flatMap((connection) => {
      const source = equipmentById.get(connection.sourceEquipment);
      const destination = equipmentById.get(connection.destinationEquipment);
      if (!source || !destination) return [];
      const sourceConnectorIndex = source.connectors.findIndex((connector) => connector.id === connection.sourceConnector);
      const destinationConnectorIndex = destination.connectors.findIndex((connector) => connector.id === connection.destinationConnector);
      if (sourceConnectorIndex < 0 || destinationConnectorIndex < 0) return [];
      return [{
        id: connection.id,
        sourceX: source.positionX + (source.outputSide === 'left' ? 0 : source.width),
        sourceY: source.positionY + source.height * ((sourceConnectorIndex + 1) / (source.connectors.length + 1)),
        sourceSide: source.outputSide ?? 'right',
        targetX: destination.positionX + (destination.inputSide === 'right' ? destination.width : 0),
        targetY: destination.positionY + destination.height * ((destinationConnectorIndex + 1) / (destination.connectors.length + 1)),
        targetSide: destination.inputSide ?? 'left'
      }];
    });
    return routeOrthogonalConnections(
      routes,
      project.equipment.map((item) => ({
        id: item.id,
        positionX: item.positionX,
        positionY: item.positionY,
        width: item.width,
        height: item.height
      })),
      cableStyle.minimumLaneSpacing
    );
  }, [project.equipment, project.connections, cableStyle.minimumLaneSpacing]);

  const edges = useMemo<Edge[]>(() => project.connections.map((connection) => ({
    id: connection.id,
    source: connection.sourceEquipment,
    target: connection.destinationEquipment,
    sourceHandle: `${connection.sourceConnector}:source`,
    targetHandle: `${connection.destinationConnector}:target`,
    type: 'orthogonal',
    data: { path: connectionLanes.get(connection.id) },
    animated: connection.signalType.toLowerCase().includes('network'),
    label: connection.label || connection.cableType,
    labelStyle: { fill: '#cbd5e1', fontSize: 10 },
    labelBgStyle: { fill: '#171b21', fillOpacity: 0.95 },
    style: { stroke: getCableColor(connection.cableType, cableStyle.cableColors), strokeWidth: cableStyle.lineWeight }
  })), [project.connections, connectionLanes, cableStyle.lineWeight, cableStyle.cableColors]);

  const onNodesChange: OnNodesChange = useCallback((changes) => {
    for (const change of changes) {
      if (change.type === 'position' && change.position) {
        if (project.areas.some((area) => area.id === change.id)) {
          updateArea(change.id, { positionX: change.position.x, positionY: change.position.y });
        } else {
          updateEquipment(change.id, { positionX: change.position.x, positionY: change.position.y });
        }
      } else if (change.type === 'dimensions' && change.dimensions && project.areas.some((area) => area.id === change.id)) {
        updateArea(change.id, {
          width: Math.max(60, change.dimensions.width),
          height: Math.max(40, change.dimensions.height)
        });
      }
    }
  }, [project.areas, updateArea, updateEquipment]);

  const getCanvasPosition = (event: React.PointerEvent<HTMLElement>) => {
    const position = reactFlowRef.current?.screenToFlowPosition({ x: event.clientX, y: event.clientY });
    if (!position || !gridEnabled) return position;
    return {
      x: Math.round(position.x / 10) * 10,
      y: Math.round(position.y / 10) * 10
    };
  };

  const handleCanvasPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    if (!drawingArea || !(event.target instanceof Element) || !event.target.closest('.react-flow__pane')) return;
    const position = getCanvasPosition(event);
    if (!position) return;
    event.preventDefault();
    event.stopPropagation();
    areaDrawStart.current = { pointerId: event.pointerId, position };
    event.currentTarget.setPointerCapture(event.pointerId);
    setAreaPreview({
      id: 'area-drawing-preview',
      label: 'Area',
      positionX: position.x,
      positionY: position.y,
      width: 1,
      height: 1,
      lineStyle: 'dashed'
    });
  };

  const handleCanvasPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const start = areaDrawStart.current;
    if (!start || start.pointerId !== event.pointerId) return;
    const position = getCanvasPosition(event);
    if (!position) return;
    setAreaPreview({
      id: 'area-drawing-preview',
      label: 'Area',
      positionX: Math.min(start.position.x, position.x),
      positionY: Math.min(start.position.y, position.y),
      width: Math.abs(position.x - start.position.x),
      height: Math.abs(position.y - start.position.y),
      lineStyle: 'dashed'
    });
  };

  const handleCanvasPointerUp = (event: React.PointerEvent<HTMLElement>) => {
    const start = areaDrawStart.current;
    if (!start || start.pointerId !== event.pointerId) return;
    const position = getCanvasPosition(event);
    areaDrawStart.current = null;
    setAreaPreview(null);
    if (position) {
      const width = Math.abs(position.x - start.position.x);
      const height = Math.abs(position.y - start.position.y);
      if (width >= 60 && height >= 40) {
        addArea({
          id: crypto.randomUUID(),
          label: 'Area',
          positionX: Math.min(start.position.x, position.x),
          positionY: Math.min(start.position.y, position.y),
          width,
          height,
          lineStyle: 'solid'
        });
        setDrawingArea(false);
      }
    }
  };

  const cancelCanvasPointer = (event: React.PointerEvent<HTMLElement>) => {
    if (areaDrawStart.current?.pointerId !== event.pointerId) return;
    areaDrawStart.current = null;
    setAreaPreview(null);
  };

  const onConnect = useCallback((connection: { source: string; sourceHandle: string | null; target: string; targetHandle: string | null }) => {
    if (!connection.sourceHandle || !connection.targetHandle || connection.source === connection.target) return;
    const sourceId = connection.sourceHandle.replace(/:source$/, '');
    const destinationId = connection.targetHandle.replace(/:target$/, '');
    const sourceEquipment = project.equipment.find((item) => item.id === connection.source);
    const destinationEquipment = project.equipment.find((item) => item.id === connection.target);
    const source = sourceEquipment?.connectors.find((connector) => connector.id === sourceId);
    const destination = destinationEquipment?.connectors.find((connector) => connector.id === destinationId);
    if (!source || !destination) return;

    if ((source.kind === 'trunk') !== (destination.kind === 'trunk')) {
      alert('A trunk connector can only patch to another trunk connector.');
      return;
    }
    if (normalizeConnectorType(source.connectorType) !== normalizeConnectorType(destination.connectorType)) {
      alert(`${source.connectorType || 'Unknown'} cannot patch to ${destination.connectorType || 'Unknown'}.`);
      return;
    }

    const canonicalType = normalizeConnectorType(source.connectorType);
    const cableType = source.kind === 'trunk' ? `${canonicalType} Multicore Trunk (${source.trunkChannels || 0} ch)` : source.connectorType;
    const signalType = ['ETHERNET', 'SDI', 'VIDEO', 'AES', 'DMX', 'XLR'].includes(canonicalType)
      ? canonicalType === 'ETHERNET' ? 'Network' : canonicalType === 'VIDEO' ? 'Video' : canonicalType === 'DMX' ? 'Lighting' : canonicalType
      : 'Audio';
    addConnection({
      id: crypto.randomUUID(),
      sourceEquipment: connection.source,
      sourceConnector: connection.sourceHandle.replace(/:source$/, ''),
      destinationEquipment: connection.target,
      destinationConnector: connection.targetHandle.replace(/:target$/, ''),
      cableType,
      signalType,
      label: ''
    });
  }, [addConnection, project.equipment]);

  const addTemplate = useCallback((template: EquipmentTemplate, position = { x: 260, y: 180 }) => {
    const id = crypto.randomUUID();
    addEquipment({
      id,
      name: template.name,
      category: template.category,
      equipmentType: template.equipmentType,
      manufacturer: template.manufacturer,
      model: template.model,
      positionX: position.x,
      positionY: position.y,
      rotation: 0,
      inputSide: 'left',
      outputSide: 'right',
      width: template.width,
      height: template.height,
      notes: '',
      imageDataUrl: template.imageDataUrl ?? '',
      connectors: template.connectors.map((connector) => ({ ...connector, id: crypto.randomUUID(), equipmentId: id }))
    });
  }, [addEquipment]);

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    const raw = event.dataTransfer.getData('application/stageplot-template');
    if (!raw) return;
    const template = JSON.parse(raw) as EquipmentTemplate;
    if (!reactFlowRef.current) return;
    const position = reactFlowRef.current.screenToFlowPosition({ x: event.clientX, y: event.clientY });
    const gridSize = 10;
    const rawX = position.x - template.width / 2;
    const rawY = position.y - template.height / 2;
    const snappedX = gridEnabled ? Math.round(rawX / gridSize) * gridSize : rawX;
    const snappedY = gridEnabled ? Math.round(rawY / gridSize) * gridSize : rawY;
    addTemplate(template, {
      x: snappedX,
      y: snappedY
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = project.id ? await saveProject(project) : await createProject(project);
      setProject(saved);
    } catch (error) {
      console.error(error);
      alert('Could not save project');
    } finally {
      setSaving(false);
    }
  };

  const handleExportProject = () => {
    try {
      const file = new Blob([createProjectFile(project)], { type: 'application/json' });
      const url = URL.createObjectURL(file);
      const anchor = document.createElement('a');
      const fileName = project.name.trim().replace(/[^a-z0-9-_]+/gi, '-') || 'stageplot-project';
      anchor.href = url;
      anchor.download = `${fileName}.stageplot.json`;
      document.body.appendChild(anchor);
      try {
        anchor.click();
      } finally {
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (error) {
      console.error(error);
      alert(error instanceof Error ? error.message : 'Could not export project file');
    }
  };

  const handleImportProject = async (file: File) => {
    try {
      const importedProject = parseProjectFile(await file.text());
      const hasCurrentProject = Boolean(
        project.id || project.name !== 'Untitled Production' || project.venue || project.date ||
        project.client || project.notes || project.logoDataUrl || project.equipment.length ||
        project.areas.length || project.connections.length || project.patchEntries.length
      );
      if (hasCurrentProject && !window.confirm('Importing this file will replace the current editor contents. The imported project will be saved as a new project. Continue?')) {
        return;
      }
      setProject(importedProject);
      setOpenDialog(false);
      setPatchEditorOpen(false);
      setDrawingArea(false);
      setAreaPreview(null);
      areaDrawStart.current = null;
    } catch (error) {
      console.error(error);
      alert(error instanceof Error ? error.message : 'Could not import project file');
    }
  };

  const handleOpen = async () => {
    try {
      setProjectList(await listProjects());
      setOpenDialog(true);
    } catch (error) {
      console.error(error);
      alert('Could not load project list');
    }
  };

  const handlePdf = async () => {
    try {
      setSaving(true);
      const saved = project.id ? await saveProject(project) : await createProject(project);
      setProject(saved);
      const query = new URLSearchParams({
        showNodeLabels: String(showNodeLabels),
        minimumLaneSpacing: String(cableStyle.minimumLaneSpacing),
        lineWeight: String(cableStyle.lineWeight),
        cableColors: JSON.stringify(Object.fromEntries(cableTypes.map((type) => [
          getCableTypeKey(type),
          getCableColor(type, cableStyle.cableColors)
        ])))
      });
      const response = await fetch(`/api/v1/projects/${encodeURIComponent(saved.id)}/pdf?${query}`);
      if (!response.ok) {
        const body = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(body?.error || `PDF export failed (${response.status})`);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${saved.name || 'stageplot'}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error(error);
      alert(error instanceof Error ? error.message : 'Could not export PDF');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleNodeLabels = () => {
    const next = !showNodeLabels;
    try {
      window.localStorage.setItem(nodeLabelsStorageKey, String(next));
      setShowNodeLabels(next);
    } catch (error) {
      console.error('Could not save the node label preference', error);
      alert('Could not save the label setting. The current setting was not changed.');
    }
  };

  const handleCableStyleChange = useCallback((updates: Partial<CableStyleSettings>) => {
    const next = { ...cableStyle, ...updates };
    try {
      window.localStorage.setItem(cableStyleStorageKey, JSON.stringify(next));
      setCableStyle(next);
    } catch (error) {
      console.error('Could not save cable style settings', error);
      alert('Could not save cable style settings. The current settings were not changed.');
    }
  }, [cableStyle]);

  useEffect(() => {
    const nextColors = { ...cableStyle.cableColors };
    const assignedColors = new Set(Object.values(nextColors).map((color) => color.toUpperCase()));
    let changed = false;

    for (const cableType of cableTypes) {
      const key = getCableTypeKey(cableType);
      if (nextColors[key]) continue;
      let color = getDefaultCableColor(cableType);
      if (assignedColors.has(color.toUpperCase())) {
        color = CABLE_COLOR_PALETTE.find((candidate) => !assignedColors.has(candidate.toUpperCase())) ?? color;
      }
      nextColors[key] = color;
      assignedColors.add(color.toUpperCase());
      changed = true;
    }

    if (changed) handleCableStyleChange({ cableColors: nextColors });
  }, [cableTypes, cableStyle.cableColors, handleCableStyleChange]);

  const handleCableColorChange = (cableType: string, color: string) => {
    handleCableStyleChange({
      cableColors: {
        ...cableStyle.cableColors,
        [getCableTypeKey(cableType)]: color.toUpperCase()
      }
    });
  };

  const handleCsv = async () => {
    try {
      setSaving(true);
      const saved = project.id ? await saveProject(project) : await createProject(project);
      setProject(saved);
      const response = await fetch(`/api/v1/projects/${encodeURIComponent(saved.id)}/csv`);
      if (!response.ok) throw new Error('Could not export patch CSV');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${saved.name || 'stageplot'}-patch.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error(error);
      alert(error instanceof Error ? error.message : 'Could not export CSV');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async () => {
    if (!project.id) return;
    try {
      setSaving(true);
      setProject(await duplicateProject(project.id));
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Could not duplicate project');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() === 'z') {
        event.preventDefault();
        undo();
      } else if (event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
      } else if (event.key.toLowerCase() === 'c') {
        const selected = project.equipment.find((item) => item.id === selectedEquipmentId);
        if (selected) clipboardRef.current = structuredClone(selected);
      } else if (event.key.toLowerCase() === 'v' && clipboardRef.current) {
        event.preventDefault();
        const source = clipboardRef.current;
        const id = crypto.randomUUID();
        addEquipment({
          ...structuredClone(source),
          id,
          name: `${source.name} Copy`,
          positionX: source.positionX + 20,
          positionY: source.positionY + 20,
          connectors: source.connectors.map((connector) => ({ ...connector, id: crypto.randomUUID(), equipmentId: id }))
        });
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [project.equipment, selectedEquipmentId, undo, redo, addEquipment]);

  const openExisting = async (id: string) => {
    setProject(await getProject(id));
    setOpenDialog(false);
  };

  return (
    <main className="flex h-full flex-col bg-ink">
      <Toolbar
        onNew={() => setProject(createEmptyProject())}
        onSave={handleSave}
        onOpen={handleOpen}
        showNodeLabels={showNodeLabels}
        onToggleNodeLabels={handleToggleNodeLabels}
        minimumLaneSpacing={cableStyle.minimumLaneSpacing}
        lineWeight={cableStyle.lineWeight}
        cableTypes={cableTypes}
        cableColors={cableStyle.cableColors}
        onMinimumLaneSpacingChange={(value) => handleCableStyleChange({ minimumLaneSpacing: value })}
        onLineWeightChange={(value) => handleCableStyleChange({ lineWeight: value })}
        onCableColorChange={handleCableColorChange}
        onResetCableColors={() => handleCableStyleChange({ cableColors: {} })}
        onImportProject={() => projectFileInputRef.current?.click()}
        onExportProject={handleExportProject}
        onPatch={() => setPatchEditorOpen(true)}
        onPdf={handlePdf}
        onCsv={handleCsv}
        onDuplicate={handleDuplicate}
        onDrawArea={() => {
          setDrawingArea((active) => !active);
          areaDrawStart.current = null;
          setAreaPreview(null);
          selectEquipment(null);
          selectArea(null);
          selectConnection(null);
        }}
        drawingArea={drawingArea}
      />
      <input
        ref={projectFileInputRef}
        className="hidden"
        type="file"
        accept=".json,application/json"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void handleImportProject(file);
          event.target.value = '';
        }}
      />
      <div className="flex min-h-0 flex-1">
        <EquipmentLibrary onAdd={(template) => addTemplate(template)} />
        <section
          className="min-w-0 flex-1"
          onDragOver={(event) => event.preventDefault()}
          onDrop={handleDrop}
          onPointerDownCapture={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={cancelCanvasPointer}
        >
          <ReactFlow
            className={[
              drawingArea ? 'area-draw-mode' : '',
              showNodeLabels ? '' : 'hide-node-labels'
            ].filter(Boolean).join(' ') || undefined}
            elevateNodesOnSelect={false}
            nodes={nodes}
            edges={edges}
            edgeTypes={edgeTypes}
            nodeTypes={nodeTypes}
            onInit={(instance) => { reactFlowRef.current = instance; }}
            onNodesChange={onNodesChange}
            onConnect={onConnect}
            onNodeClick={(_event, node) => node.type === 'area' ? selectArea(node.id) : selectEquipment(node.id)}
            onEdgeClick={(_event, edge) => selectConnection(edge.id)}
            onEdgesDelete={(deletedEdges) => deletedEdges.forEach((edge) => removeConnection(edge.id))}
            onPaneClick={() => {
              selectEquipment(null);
              selectArea(null);
              selectConnection(null);
            }}
            fitView
            snapToGrid={gridEnabled}
            snapGrid={[10, 10]}
            minZoom={0.25}
            maxZoom={2}
          >
            <Background variant={BackgroundVariant.Dots} gap={gridEnabled ? 20 : 40} size={1} color="#303741" />
            <Controls position="bottom-right" />
            <MiniMap position="bottom-left" nodeColor="#45a29e" maskColor="rgba(16,19,24,.78)" />
          </ReactFlow>
        </section>
        <PropertiesInspector />
      </div>

      {patchEditorOpen && <PatchEditor onClose={() => setPatchEditorOpen(false)} />}

      {openDialog && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="w-[420px] rounded border border-line bg-panel shadow-2xl">
            <div className="flex h-12 items-center border-b border-line px-4">
              <FolderOpen className="mr-2 h-4 w-4 text-signal" />
              <h2 className="text-sm font-semibold">Open project</h2>
              <button className="ml-auto text-slate-400 hover:text-white" onClick={() => setOpenDialog(false)}><X className="h-4 w-4" /></button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2">
              {projectList.map((item) => (
                <button key={item.id} onClick={() => openExisting(item.id)} className="mb-1 w-full rounded px-3 py-3 text-left hover:bg-ink">
                  <div className="text-sm text-slate-100">{item.name}</div>
                  <div className="text-xs text-slate-500">{item.venue || 'No venue'}</div>
                </button>
              ))}
              {projectList.length === 0 && <div className="p-6 text-center text-sm text-slate-500">No saved projects</div>}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
