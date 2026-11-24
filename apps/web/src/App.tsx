import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Background, BackgroundVariant, Controls, MiniMap, ReactFlow, type Edge, type Node, type OnNodesChange, type ReactFlowInstance } from '@xyflow/react';
import { FolderOpen, X } from 'lucide-react';
import type { EquipmentTemplate } from '@stageplot/shared';
import { EquipmentLibrary } from './components/EquipmentLibrary';
import { EquipmentNode } from './components/EquipmentNode';
import { PropertiesInspector } from './components/PropertiesInspector';
import { PatchEditor } from './components/PatchEditor';
import { Toolbar } from './components/Toolbar';
import { createEmptyProject, useEditorStore } from './stores/editorStore';
import { createProject, duplicateProject, getProject, listProjects, saveProject } from './services/projectApi';

const nodeTypes = { equipment: EquipmentNode };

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
  const { project, selectedEquipmentId, gridEnabled, setProject, addEquipment, updateEquipment, selectEquipment, selectConnection, addConnection, removeConnection, setSaving, undo, redo } = useEditorStore();
  const [openDialog, setOpenDialog] = useState(false);
  const reactFlowRef = useRef<ReactFlowInstance<Node, Edge> | null>(null);
  const clipboardRef = useRef<typeof project.equipment[number] | null>(null);
  const [patchEditorOpen, setPatchEditorOpen] = useState(false);
  const [projectList, setProjectList] = useState<Array<{ id: string; name: string; venue: string }>>([]);

  const nodes = useMemo<Node[]>(() => project.equipment.map((item) => ({
    id: item.id,
    type: 'equipment',
    position: { x: item.positionX, y: item.positionY },
    selected: item.id === selectedEquipmentId,
    data: { equipment: item },
    style: { width: item.width, height: item.height, borderRadius: 6, border: '1px solid #566170', background: '#20262e' }
  })), [project.equipment, selectedEquipmentId]);

  const edges = useMemo<Edge[]>(() => project.connections.map((connection) => ({
    id: connection.id,
    source: connection.sourceEquipment,
    target: connection.destinationEquipment,
    sourceHandle: `${connection.sourceConnector}:source`,
    targetHandle: `${connection.destinationConnector}:target`,
    type: 'smoothstep',
    animated: connection.signalType.toLowerCase().includes('network'),
    label: connection.label || connection.cableType,
    labelStyle: { fill: '#cbd5e1', fontSize: 10 },
    labelBgStyle: { fill: '#171b21', fillOpacity: 0.95 },
    style: { stroke: '#45a29e', strokeWidth: 2 }
  })), [project.connections]);

  const onNodesChange: OnNodesChange = useCallback((changes) => {
    for (const change of changes) {
      if (change.type === 'position' && change.position) updateEquipment(change.id, { positionX: change.position.x, positionY: change.position.y });
    }
  }, [updateEquipment]);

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
      const response = await fetch(`/api/v1/projects/${encodeURIComponent(saved.id)}/pdf`);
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
      <Toolbar onNew={() => setProject(createEmptyProject())} onSave={handleSave} onOpen={handleOpen} onPatch={() => setPatchEditorOpen(true)} onPdf={handlePdf} onCsv={handleCsv} onDuplicate={handleDuplicate} />
      <div className="flex min-h-0 flex-1">
        <EquipmentLibrary onAdd={(template) => addTemplate(template)} />
        <section className="min-w-0 flex-1" onDragOver={(event) => event.preventDefault()} onDrop={handleDrop}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onInit={(instance) => { reactFlowRef.current = instance; }}
            onNodesChange={onNodesChange}
            onConnect={onConnect}
            onNodeClick={(_event, node) => selectEquipment(node.id)}
            onEdgeClick={(_event, edge) => selectConnection(edge.id)}
            onEdgesDelete={(deletedEdges) => deletedEdges.forEach((edge) => removeConnection(edge.id))}
            onPaneClick={() => {
              selectEquipment(null);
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
