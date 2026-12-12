import { useState } from 'react';
import { Copy, Download, Eye, EyeOff, FileSpreadsheet, Grid3X3, List, Plus, Redo2, Save, SlidersHorizontal, Square, Trash2, Undo2, Upload } from 'lucide-react';
import { getCableColor, type CableColorMap } from '@stageplot/shared';
import { useEditorStore } from '../stores/editorStore';

interface Props {
  onNew: () => void;
  onSave: () => void;
  onOpen: () => void;
  showNodeLabels: boolean;
  onToggleNodeLabels: () => void;
  minimumLaneSpacing: number;
  lineWeight: number;
  cableTypes: string[];
  cableColors: CableColorMap;
  onMinimumLaneSpacingChange: (value: number) => void;
  onLineWeightChange: (value: number) => void;
  onCableColorChange: (cableType: string, color: string) => void;
  onResetCableColors: () => void;
  onImportProject: () => void;
  onExportProject: () => void;
  onPatch: () => void;
  onPdf: () => void;
  onCsv: () => void;
  onDuplicate: () => void;
  onDrawArea: () => void;
  drawingArea: boolean;
}

export function Toolbar({
  onNew,
  onSave,
  onOpen,
  showNodeLabels,
  onToggleNodeLabels,
  minimumLaneSpacing,
  lineWeight,
  cableTypes,
  cableColors,
  onMinimumLaneSpacingChange,
  onLineWeightChange,
  onCableColorChange,
  onResetCableColors,
  onImportProject,
  onExportProject,
  onPatch,
  onPdf,
  onCsv,
  onDuplicate,
  onDrawArea,
  drawingArea
}: Props) {
  const [cableStyleOpen, setCableStyleOpen] = useState(false);
  const { project, saving, gridEnabled, toggleGrid, selectedEquipmentId, selectedAreaId, removeEquipment, removeArea, undo, redo, canUndo, canRedo } = useEditorStore();
  return (
    <header className="relative z-50 flex h-12 shrink-0 items-center border-b border-line bg-panel px-2">
      <div className="mr-3 flex items-center gap-1 text-sm font-semibold text-slate-100">
        <img src="/local-stage-logo.png" alt="" className="h-7 w-7 rounded object-cover" />
        Local Stage
      </div>
      <button className="toolbar-button" onClick={onNew} title="New project"><Plus /> <span>New</span></button>
      <button className="toolbar-button" onClick={onOpen} title="Open project"><span>Open</span></button>
      <button className="toolbar-button" onClick={onImportProject} title="Import project from JSON"><Upload /> <span>Import</span></button>
      <button className="toolbar-button" onClick={onExportProject} title="Export project to JSON"><Download /> <span>Export</span></button>
      <button
        className={`toolbar-button ${showNodeLabels ? '' : 'text-signal'}`}
        onClick={onToggleNodeLabels}
        title={`${showNodeLabels ? 'Hide' : 'Show'} connector labels on equipment nodes and in the PDF`}
        aria-pressed={showNodeLabels}
      >
        {showNodeLabels ? <Eye /> : <EyeOff />}
        <span>Node Labels {showNodeLabels ? 'On' : 'Off'}</span>
      </button>
      <div className="relative">
        <button
          className={`toolbar-button ${cableStyleOpen ? 'bg-slate-700/50 text-white' : ''}`}
          onClick={() => setCableStyleOpen((open) => !open)}
          title="Cable routing settings"
          aria-expanded={cableStyleOpen}
        >
          <SlidersHorizontal />
          <span>Cable Style</span>
        </button>
        {cableStyleOpen && (
          <div className="absolute left-0 top-full z-[100] mt-1 max-h-[75vh] w-80 overflow-y-auto rounded border border-line bg-panel p-3 shadow-xl">
            <label className="mb-4 block text-xs text-slate-300">
              <span className="flex justify-between">
                <span>Minimum lane spacing</span>
                <span>{minimumLaneSpacing} units</span>
              </span>
              <input
                className="mt-2 w-full accent-teal-400"
                type="range"
                min={4}
                max={32}
                step={2}
                value={minimumLaneSpacing}
                onChange={(event) => onMinimumLaneSpacingChange(Number(event.target.value))}
              />
              <span className="mt-1 block text-[10px] text-slate-500">PDF uses at least 8 units for print readability.</span>
            </label>
            <label className="block text-xs text-slate-300">
              <span className="flex justify-between">
                <span>Cable line weight</span>
                <span>{Number(lineWeight.toFixed(2))} px / {(lineWeight * (2 / 3)).toFixed(1)} pt PDF</span>
              </span>
              <input
                className="mt-2 w-full accent-teal-400"
                type="range"
                min={0.5}
                max={3}
                step={0.25}
                value={lineWeight}
                onChange={(event) => onLineWeightChange(Number(event.target.value))}
              />
            </label>
            <div className="mt-4 border-t border-line pt-3">
              <div className="mb-1 text-xs font-medium text-slate-200">Cable type colors</div>
              <p className="mb-2 text-[10px] text-slate-500">Saved globally and used in the canvas and PDF.</p>
              {cableTypes.length === 0 ? (
                <p className="text-xs text-slate-500">Add a cable connection to configure its color.</p>
              ) : (
                <div className="space-y-1">
                  {cableTypes.map((cableType) => (
                    <label key={cableType} className="flex items-center justify-between gap-3 rounded px-1 py-1 text-xs text-slate-300">
                      <span className="min-w-0 truncate" title={cableType}>{cableType}</span>
                      <input
                        className="h-7 w-10 cursor-pointer rounded border border-line bg-transparent p-0.5"
                        type="color"
                        aria-label={`Color for ${cableType} cables`}
                        value={getCableColor(cableType, cableColors)}
                        onChange={(event) => onCableColorChange(cableType, event.target.value)}
                      />
                    </label>
                  ))}
                  <button className="mt-2 text-[10px] text-slate-400 hover:text-white" onClick={onResetCableColors}>
                    Reset colors to defaults
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      <button className="toolbar-button" onClick={onDuplicate} title="Duplicate project" disabled={!project.id}><Copy /> <span>Duplicate</span></button>
      <button className="toolbar-button" onClick={onSave} title="Save project"><Save /> <span>{saving ? 'Saving...' : 'Save'}</span></button>
      <button className="toolbar-button" onClick={onPatch} title="Open patch list"><List /> <span>Patch</span></button>
      <button className="toolbar-button" onClick={onPdf} title="Export PDF"><Download /> <span>PDF</span></button>
      <button className="toolbar-button" onClick={onCsv} title="Export patch CSV"><FileSpreadsheet /> <span>CSV</span></button>
      <button className={`toolbar-button ${drawingArea ? 'bg-slate-700/50 text-signal' : ''}`} onClick={onDrawArea} title={drawingArea ? 'Cancel drawing area' : 'Draw an area'}>
        <Square /> <span>{drawingArea ? 'Cancel' : 'Area'}</span>
      </button>
      <div className="mx-2 h-6 w-px bg-line" />
      <button className="toolbar-icon" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)"><Undo2 /></button>
      <button className="toolbar-icon" onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Y)"><Redo2 /></button>
      <button className={`toolbar-icon ${gridEnabled ? 'text-signal' : ''}`} onClick={toggleGrid} title="Toggle grid"><Grid3X3 /></button>
      {(selectedEquipmentId || selectedAreaId) && (
        <button
          className="toolbar-icon text-red-400"
          onClick={() => selectedEquipmentId ? removeEquipment(selectedEquipmentId) : selectedAreaId && removeArea(selectedAreaId)}
          title={selectedAreaId ? 'Delete selected area' : 'Delete selected equipment'}
        ><Trash2 /></button>
      )}
      <div className="ml-auto min-w-0 text-right">
        <div className="truncate text-sm text-slate-200">{project.name}</div>
        <div className="text-[10px] uppercase tracking-wider text-slate-500">Phase 6 workspace</div>
      </div>
    </header>
  );
}
