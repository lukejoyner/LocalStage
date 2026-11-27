import { useMemo, useRef, useState } from 'react';
import { ListPlus, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import { useEditorStore } from '../stores/editorStore';
import { createProject, saveProject } from '../services/projectApi';

interface Props {
  onClose: () => void;
}

export function PatchEditor({ onClose }: Props) {
  const {
    project,
    setProject,
    addPatchEntry,
    updatePatchEntry,
    removePatchEntry,
    renumberPatchEntries,
    generatePatchEntries,
    bulkUpdatePatchEntries
  } = useEditorStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [bulkCable, setBulkCable] = useState('');
  const [bulkSignal, setBulkSignal] = useState('');
  const [bulkNotes, setBulkNotes] = useState('');
  const [importError, setImportError] = useState('');

  const validationCount = useMemo(() => {
    const patchNumberCounts = new Map<string, number>();
    project.patchEntries.forEach((entry) => {
      const patchNumber = entry.channelNumber.trim().toUpperCase();
      patchNumberCounts.set(patchNumber, (patchNumberCounts.get(patchNumber) ?? 0) + 1);
    });
    return project.patchEntries.filter((entry) =>
      !entry.channelNumber.trim() || entry.channelNumber.length > 32 ||
      (patchNumberCounts.get(entry.channelNumber.trim().toUpperCase()) ?? 0) > 1 ||
      !entry.source.trim() || !entry.destination.trim() ||
      !entry.cableType.trim() || !entry.signalType.trim()
    ).length;
  }, [project.patchEntries]);

  const addRow = () => {
    addPatchEntry({
      id: crypto.randomUUID(),
      channelNumber: String(project.patchEntries.length + 1),
      source: '',
      destination: '',
      cableType: '',
      signalType: '',
      notes: ''
    });
  };

  const applyBulk = () => {
    const updates: Partial<{ cableType: string; signalType: string; notes: string }> = {};
    if (bulkCable) updates.cableType = bulkCable;
    if (bulkSignal) updates.signalType = bulkSignal;
    if (bulkNotes) updates.notes = bulkNotes;
    bulkUpdatePatchEntries(updates);
  };

  const importCsv = async (file: File) => {
    setImportError('');
    try {
      const saved = project.id ? await saveProject(project) : await createProject(project);
      const response = await fetch(`/api/v1/projects/${encodeURIComponent(saved.id)}/patch-import`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/csv' },
        body: await file.text()
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'CSV import failed');
      setProject(result);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'CSV import failed');
    }
  };

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 p-6">
      <section className="flex h-[min(720px,90vh)] w-[min(1120px,92vw)] flex-col rounded border border-line bg-panel shadow-2xl">
        <header className="flex h-12 shrink-0 items-center border-b border-line px-4">
          <ListPlus className="mr-2 h-4 w-4 text-signal" />
          <h2 className="text-sm font-semibold">Patch List</h2>
          <span className="ml-3 rounded bg-ink px-2 py-1 text-xs text-slate-400">{project.patchEntries.length} patch legs</span>
          {validationCount > 0 && <span className="ml-2 rounded bg-amber-950/60 px-2 py-1 text-xs text-amber-300">{validationCount} rows need review</span>}
          <button className="ml-auto text-slate-400 hover:text-white" onClick={onClose} title="Close patch editor"><X className="h-4 w-4" /></button>
        </header>

        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-3">
          <button className="toolbar-button border border-line" onClick={generatePatchEntries}><RefreshCw /> Generate from connections</button>
          <button className="toolbar-button border border-line" onClick={addRow}><ListPlus /> Add row</button>
          <button className="toolbar-button border border-line" onClick={() => renumberPatchEntries(1)}>Renumber 1-N</button>
          <button className="toolbar-button border border-line" onClick={() => fileInputRef.current?.click()}><Upload /> Import CSV</button>
          <input ref={fileInputRef} className="hidden" type="file" accept=".csv,text/csv" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importCsv(file); event.target.value = ''; }} />
        </div>

        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-3">
          <span className="text-xs text-slate-500">Bulk fill:</span>
          <input className="h-8 w-28 rounded border border-line bg-ink px-2 text-xs" placeholder="Cable" value={bulkCable} onChange={(event) => setBulkCable(event.target.value)} />
          <input className="h-8 w-28 rounded border border-line bg-ink px-2 text-xs" placeholder="Signal" value={bulkSignal} onChange={(event) => setBulkSignal(event.target.value)} />
          <input className="h-8 w-44 rounded border border-line bg-ink px-2 text-xs" placeholder="Notes" value={bulkNotes} onChange={(event) => setBulkNotes(event.target.value)} />
          <button className="toolbar-button border border-line" onClick={applyBulk}>Apply all</button>
        </div>

        {importError && <div className="border-b border-red-900/60 bg-red-950/30 px-3 py-2 text-xs text-red-300">{importError}</div>}

        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-ink text-left text-slate-400">
              <tr>
                <th className="w-24 border-b border-line px-3 py-2">Patch #</th>
                <th className="border-b border-line px-3 py-2">From</th>
                <th className="border-b border-line px-3 py-2">To</th>
                <th className="w-32 border-b border-line px-3 py-2">Cable</th>
                <th className="w-32 border-b border-line px-3 py-2">Signal</th>
                <th className="min-w-40 border-b border-line px-3 py-2">Notes</th>
                <th className="w-12 border-b border-line px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {project.patchEntries.map((entry) => (
                <tr key={entry.id} className="group border-b border-line/70 hover:bg-ink/60">
                  <td className="px-2 py-1">
                    <input className="h-8 w-16 rounded border border-line bg-ink px-2 text-slate-100" type="text" maxLength={32} placeholder="A1" aria-label="Patch number" value={entry.channelNumber ?? ''} onChange={(event) => updatePatchEntry(entry.id, { channelNumber: event.target.value })} />
                  </td>
                  <td className="px-2 py-1"><input className="h-8 w-full rounded border border-transparent bg-transparent px-2 text-slate-100 hover:border-line focus:border-signal focus:bg-ink" value={entry.source ?? ''} onChange={(event) => updatePatchEntry(entry.id, { source: event.target.value })} /></td>
                  <td className="px-2 py-1"><input className="h-8 w-full rounded border border-transparent bg-transparent px-2 text-slate-100 hover:border-line focus:border-signal focus:bg-ink" value={entry.destination ?? ''} onChange={(event) => updatePatchEntry(entry.id, { destination: event.target.value })} /></td>
                  <td className="px-2 py-1"><input className="h-8 w-full rounded border border-transparent bg-transparent px-2 text-slate-100 hover:border-line focus:border-signal focus:bg-ink" value={entry.cableType ?? ''} onChange={(event) => updatePatchEntry(entry.id, { cableType: event.target.value })} /></td>
                  <td className="px-2 py-1"><input className="h-8 w-full rounded border border-transparent bg-transparent px-2 text-slate-100 hover:border-line focus:border-signal focus:bg-ink" value={entry.signalType ?? ''} onChange={(event) => updatePatchEntry(entry.id, { signalType: event.target.value })} /></td>
                  <td className="px-2 py-1"><input className="h-8 w-full rounded border border-transparent bg-transparent px-2 text-slate-100 hover:border-line focus:border-signal focus:bg-ink" value={entry.notes ?? ''} onChange={(event) => updatePatchEntry(entry.id, { notes: event.target.value })} /></td>
                  <td className="px-2 py-1"><button className="flex h-8 w-8 items-center justify-center rounded text-slate-500 hover:bg-red-950/40 hover:text-red-400" onClick={() => removePatchEntry(entry.id)} title="Delete row"><Trash2 className="h-3.5 w-3.5" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {project.patchEntries.length === 0 && (
            <div className="p-10 text-center text-sm text-slate-500">No patch entries. Generate from connections or add a row.</div>
          )}
        </div>
      </section>
    </div>
  );
}
