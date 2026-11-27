import { create } from 'zustand';
import type { CanvasArea, Connection, Equipment, PatchEntry, Project } from '@stageplot/shared';

interface EditorState {
  project: Project;
  selectedEquipmentId: string | null;
  selectedAreaId: string | null;
  selectedConnectionId: string | null;
  gridEnabled: boolean;
  saving: boolean;
  setProject: (project: Project) => void;
  updateProjectField: (field: 'name' | 'venue' | 'date' | 'client' | 'notes' | 'logoDataUrl', value: string) => void;
  addEquipment: (equipment: Equipment) => void;
  updateEquipment: (id: string, updates: Partial<Equipment>) => void;
  removeEquipment: (id: string) => void;
  addArea: (area: CanvasArea) => void;
  updateArea: (id: string, updates: Partial<CanvasArea>) => void;
  removeArea: (id: string) => void;
  selectEquipment: (id: string | null) => void;
  selectArea: (id: string | null) => void;
  addConnection: (connection: Connection) => void;
  updateConnection: (id: string, updates: Partial<Connection>) => void;
  removeConnection: (id: string) => void;
  selectConnection: (id: string | null) => void;
  toggleGrid: () => void;
  setSaving: (saving: boolean) => void;
  setPatchEntries: (entries: PatchEntry[]) => void;
  addPatchEntry: (entry: PatchEntry) => void;
  updatePatchEntry: (id: string, updates: Partial<PatchEntry>) => void;
  removePatchEntry: (id: string) => void;
  renumberPatchEntries: (start?: number) => void;
  generatePatchEntries: () => void;
  bulkUpdatePatchEntries: (updates: Partial<Pick<PatchEntry, 'cableType' | 'signalType' | 'notes'>>) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

const historyPast: Project[] = [];
const historyFuture: Project[] = [];
let historyApplying = false;

export const createEmptyProject = (): Project => ({
  id: '',
  name: 'Untitled Production',
  venue: '',
  date: '',
  client: '',
  notes: '',
  equipment: [],
  areas: [],
  connections: [],
  patchEntries: []
});

export const useEditorStore = create<EditorState>((set) => ({
  project: createEmptyProject(),
  selectedEquipmentId: null,
  selectedAreaId: null,
  selectedConnectionId: null,
  gridEnabled: true,
  saving: false,
  setProject: (project) => set({ project, selectedEquipmentId: null, selectedAreaId: null, selectedConnectionId: null }),
  updateProjectField: (field, value) => set((state) => ({
    project: { ...state.project, [field]: value }
  })),
  addEquipment: (equipment) => set((state) => ({
    project: { ...state.project, equipment: [...state.project.equipment, equipment] },
    selectedEquipmentId: equipment.id
  })),
  updateEquipment: (id, updates) => set((state) => ({
    project: {
      ...state.project,
      equipment: state.project.equipment.map((item) => item.id === id ? { ...item, ...updates } : item)
    }
  })),
  removeEquipment: (id) => set((state) => ({
    project: {
      ...state.project,
      equipment: state.project.equipment.filter((item) => item.id !== id),
      connections: state.project.connections.filter((item) => item.sourceEquipment !== id && item.destinationEquipment !== id)
    },
    selectedEquipmentId: null
  })),
  addArea: (area) => set((state) => ({
    project: { ...state.project, areas: [...state.project.areas, area] },
    selectedEquipmentId: null,
    selectedAreaId: area.id,
    selectedConnectionId: null
  })),
  updateArea: (id, updates) => set((state) => ({
    project: {
      ...state.project,
      areas: state.project.areas.map((area) => area.id === id ? { ...area, ...updates } : area)
    }
  })),
  removeArea: (id) => set((state) => ({
    project: { ...state.project, areas: state.project.areas.filter((area) => area.id !== id) },
    selectedAreaId: null
  })),
  selectEquipment: (selectedEquipmentId) => set({ selectedEquipmentId, selectedAreaId: null, selectedConnectionId: null }),
  selectArea: (selectedAreaId) => set({ selectedEquipmentId: null, selectedAreaId, selectedConnectionId: null }),
  addConnection: (connection) => set((state) => ({
    project: { ...state.project, connections: [...state.project.connections, connection] },
    selectedConnectionId: connection.id,
    selectedEquipmentId: null
  })),
  updateConnection: (id, updates) => set((state) => ({
    project: {
      ...state.project,
      connections: state.project.connections.map((item) => item.id === id ? { ...item, ...updates } : item)
    }
  })),
  removeConnection: (id) => set((state) => ({
    project: { ...state.project, connections: state.project.connections.filter((item) => item.id !== id) },
    selectedConnectionId: null
  })),
  selectConnection: (selectedConnectionId) => set({ selectedConnectionId, selectedEquipmentId: null, selectedAreaId: null }),
  toggleGrid: () => set((state) => ({ gridEnabled: !state.gridEnabled })),
  setSaving: (saving) => set({ saving }),
  setPatchEntries: (patchEntries) => set((state) => ({ project: { ...state.project, patchEntries } })),
  addPatchEntry: (entry) => set((state) => ({
    project: { ...state.project, patchEntries: [...state.project.patchEntries, entry] }
  })),
  updatePatchEntry: (id, updates) => set((state) => ({
    project: {
      ...state.project,
      patchEntries: state.project.patchEntries.map((entry) => entry.id === id ? { ...entry, ...updates } : entry)
    }
  })),
  removePatchEntry: (id) => set((state) => ({
    project: { ...state.project, patchEntries: state.project.patchEntries.filter((entry) => entry.id !== id) }
  })),
  renumberPatchEntries: (start = 1) => set((state) => ({
    project: {
      ...state.project,
      patchEntries: state.project.patchEntries.map((entry, index) => ({ ...entry, channelNumber: String(start + index) }))
    }
  })),
  canUndo: false,
  canRedo: false,
  undo: () => set((state) => {
    const previous = historyPast.pop();
    if (!previous) return {};
    historyFuture.push(structuredClone(state.project));
    historyApplying = true;
    previousProject = previous;
    const next = { project: previous, selectedEquipmentId: null, selectedAreaId: null, selectedConnectionId: null, canUndo: historyPast.length > 0, canRedo: true };
    queueMicrotask(() => { historyApplying = false; });
    return next;
  }),
  redo: () => set((state) => {
    const nextProject = historyFuture.pop();
    if (!nextProject) return {};
    historyPast.push(structuredClone(state.project));
    historyApplying = true;
    previousProject = nextProject;
    const next = { project: nextProject, selectedEquipmentId: null, selectedAreaId: null, selectedConnectionId: null, canUndo: true, canRedo: historyFuture.length > 0 };
    queueMicrotask(() => { historyApplying = false; });
    return next;
  }),
  bulkUpdatePatchEntries: (updates) => set((state) => ({
    project: {
      ...state.project,
      patchEntries: state.project.patchEntries.map((entry) => ({ ...entry, ...updates }))
    }
  })),
  generatePatchEntries: () => set((state) => {
    const equipmentById = new Map(state.project.equipment.map((item) => [item.id, item]));
    const generated = state.project.connections.map((connection, index) => {
      const source = equipmentById.get(connection.sourceEquipment);
      const destination = equipmentById.get(connection.destinationEquipment);
      const sourceConnector = source?.connectors.find((connector) => connector.id === connection.sourceConnector);
      const destinationConnector = destination?.connectors.find((connector) => connector.id === connection.destinationConnector);
      return {
        id: connection.id,
        channelNumber: String(index + 1),
        source: `${source?.name || 'Unknown'}${sourceConnector ? ` / ${sourceConnector.label}` : ''}`,
        destination: `${destination?.name || 'Unknown'}${destinationConnector ? ` / ${destinationConnector.label}` : ''}`,
        cableType: connection.cableType,
        signalType: connection.signalType,
        notes: connection.label
      };
    });
    return { project: { ...state.project, patchEntries: generated } };
  })
}));

let previousProject = useEditorStore.getState().project;
useEditorStore.subscribe((state) => {
  if (historyApplying || state.project === previousProject) return;
  historyPast.push(structuredClone(previousProject));
  if (historyPast.length > 100) historyPast.shift();
  historyFuture.length = 0;
  previousProject = state.project;
  if (!state.canUndo) {
    useEditorStore.setState({ canUndo: true, canRedo: false });
  }
});
