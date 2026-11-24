import { Copy, Download, FileSpreadsheet, Grid3X3, List, Plus, Redo2, Save, Trash2, Undo2 } from 'lucide-react';
import { useEditorStore } from '../stores/editorStore';

interface Props {
  onNew: () => void;
  onSave: () => void;
  onOpen: () => void;
  onPatch: () => void;
  onPdf: () => void;
  onCsv: () => void;
  onDuplicate: () => void;
}

export function Toolbar({ onNew, onSave, onOpen, onPatch, onPdf, onCsv, onDuplicate }: Props) {
  const { project, saving, gridEnabled, toggleGrid, selectedEquipmentId, removeEquipment, undo, redo, canUndo, canRedo } = useEditorStore();
  return (
    <header className="flex h-12 shrink-0 items-center border-b border-line bg-panel px-2">
      <div className="mr-3 flex items-center gap-1 text-sm font-semibold text-slate-100">
        <span className="flex h-7 w-7 items-center justify-center rounded bg-signal text-xs text-ink">SP</span>
        StagePlot Pro
      </div>
      <button className="toolbar-button" onClick={onNew} title="New project"><Plus /> <span>New</span></button>
      <button className="toolbar-button" onClick={onOpen} title="Open project"><span>Open</span></button>
      <button className="toolbar-button" onClick={onDuplicate} title="Duplicate project" disabled={!project.id}><Copy /> <span>Duplicate</span></button>
      <button className="toolbar-button" onClick={onSave} title="Save project"><Save /> <span>{saving ? 'Saving...' : 'Save'}</span></button>
      <button className="toolbar-button" onClick={onPatch} title="Open patch list"><List /> <span>Patch</span></button>
      <button className="toolbar-button" onClick={onPdf} title="Export PDF"><Download /> <span>PDF</span></button>
      <button className="toolbar-button" onClick={onCsv} title="Export patch CSV"><FileSpreadsheet /> <span>CSV</span></button>
      <div className="mx-2 h-6 w-px bg-line" />
      <button className="toolbar-icon" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)"><Undo2 /></button>
      <button className="toolbar-icon" onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Y)"><Redo2 /></button>
      <button className={`toolbar-icon ${gridEnabled ? 'text-signal' : ''}`} onClick={toggleGrid} title="Toggle grid"><Grid3X3 /></button>
      {selectedEquipmentId && (
        <button className="toolbar-icon text-red-400" onClick={() => removeEquipment(selectedEquipmentId)} title="Delete selected equipment"><Trash2 /></button>
      )}
      <div className="ml-auto min-w-0 text-right">
        <div className="truncate text-sm text-slate-200">{project.name}</div>
        <div className="text-[10px] uppercase tracking-wider text-slate-500">Phase 6 workspace</div>
      </div>
    </header>
  );
}
