import { useMemo, useState } from 'react';
import { BookmarkPlus, Search } from 'lucide-react';
import { EQUIPMENT_CATALOG, type EquipmentCategory, type EquipmentTemplate } from '@stageplot/shared';
import { useEditorStore } from '../stores/editorStore';

const categories: EquipmentCategory[] = ['Audio', 'Video', 'Lighting', 'Network'];

interface Props {
  onAdd: (template: EquipmentTemplate) => void;
}

export function EquipmentLibrary({ onAdd }: Props) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<EquipmentCategory | 'All'>('All');
  const [customTemplates, setCustomTemplates] = useState<EquipmentTemplate[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('stageplot-custom-equipment') ?? '[]') as EquipmentTemplate[];
    } catch {
      return [];
    }
  });
  const { project, selectedEquipmentId } = useEditorStore();

  const saveSelectedTemplate = () => {
    const selected = project.equipment.find((item) => item.id === selectedEquipmentId);
    if (!selected) return;
    const template: EquipmentTemplate = {
      equipmentType: `custom-${crypto.randomUUID()}`,
      name: selected.name,
      category: selected.category,
      manufacturer: selected.manufacturer,
      model: selected.model,
      width: selected.width,
      height: selected.height,
      imageDataUrl: selected.imageDataUrl,
      connectors: selected.connectors.map(({ label, connectorType, direction }) => ({ label, connectorType, direction }))
    };
    const next = [...customTemplates, template];
    setCustomTemplates(next);
    localStorage.setItem('stageplot-custom-equipment', JSON.stringify(next));
  };

  const filtered = useMemo(() => [...EQUIPMENT_CATALOG, ...customTemplates].filter((item) => {
    const matchesCategory = category === 'All' || item.category === category;
    const matchesQuery = `${item.name} ${item.equipmentType} ${item.manufacturer} ${item.model}`
      .toLowerCase()
      .includes(query.toLowerCase());
    return matchesCategory && matchesQuery;
  }), [category, query]);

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
          disabled={!selectedEquipmentId}
        ><BookmarkPlus className="h-3.5 w-3.5" /> Save selected as template</button>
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
