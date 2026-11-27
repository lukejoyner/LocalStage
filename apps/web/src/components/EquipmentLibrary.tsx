import { useMemo, useRef, useState } from 'react';
import { BookmarkPlus, Download, Search, Upload } from 'lucide-react';
import { EQUIPMENT_CATALOG, type ConnectorDirection, type Equipment, type EquipmentCategory, type EquipmentTemplate } from '@stageplot/shared';
import { useEditorStore } from '../stores/editorStore';

const categories: EquipmentCategory[] = ['Audio', 'Video', 'Lighting', 'Network'];
const customEquipmentFormat = 'stageplot-custom-equipment';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseCustomTemplates(value: unknown): EquipmentTemplate[] {
  if (!isRecord(value) || value.format !== customEquipmentFormat || value.version !== 1 || !Array.isArray(value.templates)) {
    throw new Error('This file is not a supported Local Stage custom equipment export.');
  }

  return value.templates.map((entry, index) => {
    if (!isRecord(entry)) throw new Error(`Template ${index + 1} is invalid.`);
    if (typeof entry.name !== 'string' || !entry.name.trim() ||
      typeof entry.category !== 'string' || !categories.includes(entry.category as EquipmentCategory) ||
      typeof entry.width !== 'number' || !Number.isFinite(entry.width) || entry.width <= 0 ||
      typeof entry.height !== 'number' || !Number.isFinite(entry.height) || entry.height <= 0 ||
      !Array.isArray(entry.connectors)) {
      throw new Error(`Template ${index + 1} has invalid equipment details.`);
    }

    const connectors = entry.connectors.map((connector, connectorIndex) => {
      if (!isRecord(connector) || typeof connector.label !== 'string' || typeof connector.connectorType !== 'string' ||
        !['input', 'output', 'bidirectional'].includes(connector.direction as string) ||
        (connector.kind !== undefined && !['standard', 'trunk'].includes(connector.kind as string)) ||
        (connector.trunkChannels !== undefined &&
          (typeof connector.trunkChannels !== 'number' || !Number.isInteger(connector.trunkChannels) || connector.trunkChannels < 1 || connector.trunkChannels > 256))) {
        throw new Error(`Template ${index + 1}, connector ${connectorIndex + 1} is invalid.`);
      }
      return {
        label: connector.label,
        connectorType: connector.connectorType,
        direction: connector.direction as ConnectorDirection,
        ...(connector.kind ? { kind: connector.kind as 'standard' | 'trunk' } : {}),
        ...(connector.trunkChannels !== undefined ? { trunkChannels: connector.trunkChannels as number } : {})
      };
    });

    if ((entry.manufacturer !== undefined && typeof entry.manufacturer !== 'string') ||
      (entry.model !== undefined && typeof entry.model !== 'string') ||
      (entry.imageDataUrl !== undefined &&
        (typeof entry.imageDataUrl !== 'string' || (entry.imageDataUrl !== '' && !entry.imageDataUrl.startsWith('data:image/'))))) {
      throw new Error(`Template ${index + 1} has invalid optional fields.`);
    }

    return {
      equipmentType: typeof entry.equipmentType === 'string' && entry.equipmentType.startsWith('custom-')
        ? entry.equipmentType
        : `custom-${crypto.randomUUID()}`,
      name: entry.name,
      category: entry.category as EquipmentCategory,
      manufacturer: typeof entry.manufacturer === 'string' ? entry.manufacturer : '',
      model: typeof entry.model === 'string' ? entry.model : '',
      width: entry.width,
      height: entry.height,
      ...(typeof entry.imageDataUrl === 'string' ? { imageDataUrl: entry.imageDataUrl } : {}),
      connectors
    };
  });
}

function createEquipmentTemplate(equipment: Equipment): EquipmentTemplate {
  return {
    equipmentType: `custom-${crypto.randomUUID()}`,
    name: equipment.name,
    category: equipment.category,
    manufacturer: equipment.manufacturer,
    model: equipment.model,
    width: equipment.width,
    height: equipment.height,
    imageDataUrl: equipment.imageDataUrl,
    connectors: equipment.connectors.map(({ label, connectorType, direction, kind, trunkChannels }) => ({
      label,
      connectorType,
      direction,
      kind,
      trunkChannels
    }))
  };
}

function downloadCustomEquipment(templates: EquipmentTemplate[], filename: string): void {
  const file = new Blob([JSON.stringify({
    $schema: './custom-equipment.schema.json',
    format: customEquipmentFormat,
    version: 1,
    templates
  }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

interface Props {
  onAdd: (template: EquipmentTemplate) => void;
}

export function EquipmentLibrary({ onAdd }: Props) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<EquipmentCategory | 'All'>('All');
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const [customTemplates, setCustomTemplates] = useState<EquipmentTemplate[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('stageplot-custom-equipment') ?? '[]') as EquipmentTemplate[];
    } catch {
      return [];
    }
  });
  const { project, selectedEquipmentId } = useEditorStore();
  const selectedEquipment = project.equipment.find((item) => item.id === selectedEquipmentId);

  const saveSelectedTemplate = () => {
    if (!selectedEquipment) return;
    const template = createEquipmentTemplate(selectedEquipment);
    const next = [...customTemplates, template];
    try {
      localStorage.setItem('stageplot-custom-equipment', JSON.stringify(next));
      setCustomTemplates(next);
      setFeedback({ type: 'success', message: 'Template saved to your custom library.' });
    } catch (error) {
      setFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Could not save the custom template.' });
    }
  };

  const exportSelectedEquipment = () => {
    if (!selectedEquipment) return;
    setFeedback(null);
    try {
      const template = createEquipmentTemplate(selectedEquipment);
      const filename = `${selectedEquipment.name.trim().replace(/[^a-z0-9-_]+/gi, '-') || 'custom-equipment'}.json`;
      downloadCustomEquipment([template], filename);
      setFeedback({ type: 'success', message: 'Selected equipment exported.' });
    } catch (error) {
      setFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Could not export selected equipment.' });
    }
  };

  const importTemplates = async (file: File) => {
    setFeedback(null);
    try {
      const imported = parseCustomTemplates(JSON.parse(await file.text()) as unknown);
      const merged = new Map(customTemplates.map((template) => [template.equipmentType, template]));
      imported.forEach((template) => merged.set(template.equipmentType, template));
      const next = [...merged.values()];
      localStorage.setItem('stageplot-custom-equipment', JSON.stringify(next));
      setCustomTemplates(next);
      setFeedback({ type: 'success', message: `Imported ${imported.length} custom template${imported.length === 1 ? '' : 's'}.` });
    } catch (error) {
      setFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Could not import custom equipment.' });
    }
  };

  const exportTemplates = () => {
    setFeedback(null);
    try {
      downloadCustomEquipment(customTemplates, 'stageplot-custom-equipment.json');
      setFeedback({ type: 'success', message: 'Custom equipment exported.' });
    } catch (error) {
      setFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Could not export custom equipment.' });
    }
  };

  const filtered = useMemo(() => [...EQUIPMENT_CATALOG, ...customTemplates].filter((item) => {
    const matchesCategory = category === 'All' || item.category === category;
    const matchesQuery = `${item.name} ${item.equipmentType} ${item.manufacturer} ${item.model}`
      .toLowerCase()
      .includes(query.toLowerCase());
    return matchesCategory && matchesQuery;
  }), [category, customTemplates, query]);

  return (
    <aside className="flex w-[248px] shrink-0 flex-col border-r border-line bg-panel">
      <div className="border-b border-line p-3">
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-500" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search equipment"
            className="h-9 w-full rounded border border-line bg-ink pl-8 pr-3 text-sm text-slate-100 outline-none focus:border-signal"
          />
        </div>
        <button
          className="mt-2 flex h-9 w-full items-center justify-center gap-2 rounded border border-line text-xs text-slate-300 hover:bg-ink disabled:cursor-not-allowed disabled:opacity-40"
          onClick={saveSelectedTemplate}
          disabled={!selectedEquipment}
        ><BookmarkPlus className="h-3.5 w-3.5" /> Save selected as template</button>
        <button
          className="mt-2 flex h-9 w-full items-center justify-center gap-2 rounded border border-line text-xs text-slate-300 hover:bg-ink disabled:cursor-not-allowed disabled:opacity-40"
          onClick={exportSelectedEquipment}
          disabled={!selectedEquipment}
        ><Download className="h-3.5 w-3.5" /> Export selected equipment</button>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            className="flex h-9 items-center justify-center gap-2 rounded border border-line text-xs text-slate-300 hover:bg-ink"
            onClick={() => importInputRef.current?.click()}
          ><Upload className="h-3.5 w-3.5" /> Import</button>
          <button
            className="flex h-9 items-center justify-center gap-2 rounded border border-line text-xs text-slate-300 hover:bg-ink disabled:cursor-not-allowed disabled:opacity-40"
            onClick={exportTemplates}
            disabled={customTemplates.length === 0}
          ><Download className="h-3.5 w-3.5" /> Export</button>
          <input
            ref={importInputRef}
            className="hidden"
            type="file"
            accept=".json,application/json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importTemplates(file);
              event.target.value = '';
            }}
          />
        </div>
        <a
          className="mt-2 flex h-8 items-center justify-center rounded border border-line text-xs text-slate-400 hover:bg-ink hover:text-slate-200"
          href="/custom-equipment.schema.json"
          download="custom-equipment.schema.json"
        >Download import definition</a>
        {feedback && (
          <p className={`mt-2 text-xs ${feedback.type === 'error' ? 'text-red-400' : 'text-emerald-400'}`} role={feedback.type === 'error' ? 'alert' : 'status'}>
            {feedback.message}
          </p>
        )}
        <select
          value={category}
          onChange={(event) => setCategory(event.target.value as EquipmentCategory | 'All')}
          className="mt-2 h-9 w-full rounded border border-line bg-ink px-2 text-sm text-slate-200 outline-none"
        >
          <option>All</option>
          {categories.map((item) => <option key={item}>{item}</option>)}
        </select>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {filtered.map((item) => (
          <button
            key={item.equipmentType}
            draggable
            onDragStart={(event) => event.dataTransfer.setData('application/stageplot-template', JSON.stringify(item))}
            onDoubleClick={() => onAdd(item)}
            className="mb-1 flex w-full items-center rounded border border-transparent px-2 py-2 text-left text-sm text-slate-200 hover:border-line hover:bg-ink"
            title="Drag onto canvas or double-click to add"
          >
            <span className="mr-2 h-8 w-8 shrink-0 rounded bg-slate-700/60 text-center leading-8 text-xs text-signal">{item.category[0]}</span>
            <span className="min-w-0">
              <span className="block truncate">{item.name}</span>
              <span className="block text-xs text-slate-500">{item.category}</span>
            </span>
          </button>
        ))}
      </div>
    </aside>
  );
}
