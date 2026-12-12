import type { ConnectorSide } from '@stageplot/shared';
import { useEditorStore } from '../stores/editorStore';

export function PropertiesInspector() {
  const {
    project,
    selectedEquipmentId,
    selectedAreaId,
    selectedConnectionId,
    updateProjectField,
    updateEquipment,
    updateArea,
    removeArea,
    updateConnection,
    removeConnection
  } = useEditorStore();
  const selectedEquipment = project.equipment.find((item) => item.id === selectedEquipmentId);
  const selectedArea = project.areas.find((item) => item.id === selectedAreaId);
  const selectedConnection = project.connections.find((item) => item.id === selectedConnectionId);

  const sourceEquipment = selectedConnection
    ? project.equipment.find((item) => item.id === selectedConnection.sourceEquipment)
    : undefined;
  const destinationEquipment = selectedConnection
    ? project.equipment.find((item) => item.id === selectedConnection.destinationEquipment)
    : undefined;

  return (
    <aside className="w-[260px] shrink-0 overflow-y-auto border-l border-line bg-panel p-3">
      {selectedConnection ? (
        <>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Connection</h2>
          <div className="mb-3 rounded border border-line bg-ink p-2 text-xs">
            <div className="text-slate-500">Source</div>
            <div className="mb-2 text-slate-100">{sourceEquipment?.name || 'Unknown equipment'}</div>
            <div className="text-slate-500">Destination</div>
            <div className="text-slate-100">{destinationEquipment?.name || 'Unknown equipment'}</div>
          </div>
          <label className="field-label">Cable type
            <input className="field-input" value={selectedConnection.cableType} onChange={(event) => updateConnection(selectedConnection.id, { cableType: event.target.value })} />
          </label>
          <label className="field-label">Signal type
            <input className="field-input" value={selectedConnection.signalType} onChange={(event) => updateConnection(selectedConnection.id, { signalType: event.target.value })} />
          </label>
          <label className="field-label">Label
            <input className="field-input" value={selectedConnection.label} onChange={(event) => updateConnection(selectedConnection.id, { label: event.target.value })} />
          </label>
          <button
            className="mt-2 h-9 w-full rounded border border-red-900/70 text-xs text-red-400 hover:bg-red-950/40"
            onClick={() => removeConnection(selectedConnection.id)}
          >
            Delete connection
          </button>
        </>
      ) : selectedEquipment ? (
        <>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Equipment</h2>
          <label className="field-label">Name
            <input className="field-input" value={selectedEquipment.name} onChange={(event) => updateEquipment(selectedEquipment.id, { name: event.target.value })} />
          </label>
          <label className="field-label">Manufacturer
            <input className="field-input" value={selectedEquipment.manufacturer ?? ''} onChange={(event) => updateEquipment(selectedEquipment.id, { manufacturer: event.target.value })} />
          </label>
          <label className="field-label">Model
            <input className="field-input" value={selectedEquipment.model ?? ''} onChange={(event) => updateEquipment(selectedEquipment.id, { model: event.target.value })} />
          </label>
          <div className="mb-3 grid grid-cols-2 gap-2">
            <label className="field-label">Input side
              <select
                className="field-input"
                value={selectedEquipment.inputSide}
                onChange={(event) => updateEquipment(selectedEquipment.id, { inputSide: event.target.value as ConnectorSide })}
              >
                <option value="left">Left</option>
                <option value="right">Right</option>
              </select>
            </label>
            <label className="field-label">Output side
              <select
                className="field-input"
                value={selectedEquipment.outputSide}
                onChange={(event) => updateEquipment(selectedEquipment.id, { outputSide: event.target.value as ConnectorSide })}
              >
                <option value="left">Left</option>
                <option value="right">Right</option>
              </select>
            </label>
          </div>
          <label className="field-label">Equipment image
            {selectedEquipment.imageDataUrl && (
              <img className="mt-1 h-20 w-full rounded border border-line bg-ink object-contain" src={selectedEquipment.imageDataUrl} alt="" />
            )}
            <input
              className="mt-2 w-full text-xs text-slate-400 file:mr-2 file:rounded file:border-0 file:bg-signal file:px-2 file:py-1.5 file:text-xs file:text-ink"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => updateEquipment(selectedEquipment.id, { imageDataUrl: String(reader.result) });
                reader.readAsDataURL(file);
              }}
            />
            {selectedEquipment.imageDataUrl && (
              <button className="mt-2 h-8 w-full rounded border border-line text-xs text-slate-400 hover:text-white" onClick={() => updateEquipment(selectedEquipment.id, { imageDataUrl: '' })}>Remove image</button>
            )}
          </label>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Connectors</h3>
            <button
              className="h-8 rounded border border-line px-2 text-xs text-signal hover:bg-ink"
              onClick={() => updateEquipment(selectedEquipment.id, {
                connectors: [...selectedEquipment.connectors, {
                  id: crypto.randomUUID(),
                  equipmentId: selectedEquipment.id,
                  label: `Connector ${selectedEquipment.connectors.length + 1}`,
                  connectorType: 'Custom',
                  direction: 'bidirectional',
                  kind: 'standard',
                  trunkChannels: 0
                }]
              })}
            >Add</button>
          </div>
          <div className="mb-3 space-y-2">
            {selectedEquipment.connectors.map((connector) => (
              <div key={connector.id} className="rounded border border-line bg-ink p-2">
                <input
                  className="field-input mb-1"
                  value={connector.label}
                  placeholder="Label"
                  onChange={(event) => updateEquipment(selectedEquipment.id, {
                    connectors: selectedEquipment.connectors.map((item) => item.id === connector.id ? { ...item, label: event.target.value } : item)
                  })}
                />
                <div className="mb-1 grid grid-cols-2 gap-1">
                  <select
                    className="field-input mb-0"
                    value={connector.kind ?? 'standard'}
                    onChange={(event) => updateEquipment(selectedEquipment.id, {
                      connectors: selectedEquipment.connectors.map((item) => item.id === connector.id
                        ? { ...item, kind: event.target.value as 'standard' | 'trunk', trunkChannels: event.target.value === 'trunk' ? (item.trunkChannels || 8) : 0 }
                        : item)
                    })}
                  >
                    <option value="standard">Standard</option>
                    <option value="trunk">Multicore trunk</option>
                  </select>
                  {connector.kind === 'trunk' && (
                    <input
                      className="field-input mb-0"
                      type="number"
                      min="1"
                      max="256"
                      value={connector.trunkChannels || 8}
                      onChange={(event) => updateEquipment(selectedEquipment.id, {
                        connectors: selectedEquipment.connectors.map((item) => item.id === connector.id
                          ? { ...item, trunkChannels: Math.min(256, Math.max(1, Number(event.target.value) || 1)) }
                          : item)
                      })}
                    />
                  )}
                </div>
                <input
                  className="field-input mb-1"
                  value={connector.connectorType}
                  placeholder="Connector type"
                  onChange={(event) => updateEquipment(selectedEquipment.id, {
                    connectors: selectedEquipment.connectors.map((item) => item.id === connector.id ? { ...item, connectorType: event.target.value } : item)
                  })}
                />
                <div className="flex items-center gap-1">
                  <select
                    className="field-input mb-0 flex-1"
                    value={connector.direction}
                    onChange={(event) => updateEquipment(selectedEquipment.id, {
                      connectors: selectedEquipment.connectors.map((item) => item.id === connector.id ? { ...item, direction: event.target.value as 'input' | 'output' | 'bidirectional' } : item)
                    })}
                  >
                    <option value="input">Input</option>
                    <option value="output">Output</option>
                    <option value="bidirectional">Bidirectional</option>
                  </select>
                  <button
                    className="h-9 w-9 rounded border border-red-900/60 text-xs text-red-400 hover:bg-red-950/40"
                    title="Remove connector"
                    onClick={() => {
                      project.connections
                        .filter((connection) => connection.sourceConnector === connector.id || connection.destinationConnector === connector.id)
                        .forEach((connection) => removeConnection(connection.id));
                      updateEquipment(selectedEquipment.id, {
                        connectors: selectedEquipment.connectors.filter((item) => item.id !== connector.id)
                      });
                    }}
                  >X</button>
                </div>
              </div>
            ))}
          </div>
          <label className="field-label">Notes
            <textarea className="field-input min-h-20 resize-y" value={selectedEquipment.notes ?? ''} onChange={(event) => updateEquipment(selectedEquipment.id, { notes: event.target.value })} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="field-label">X
              <input className="field-input" type="number" value={Math.round(selectedEquipment.positionX)} onChange={(event) => updateEquipment(selectedEquipment.id, { positionX: Number(event.target.value) })} />
            </label>
            <label className="field-label">Y
              <input className="field-input" type="number" value={Math.round(selectedEquipment.positionY)} onChange={(event) => updateEquipment(selectedEquipment.id, { positionY: Number(event.target.value) })} />
            </label>
          </div>
        </>
      ) : selectedArea ? (
        <>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Area</h2>
          <label className="field-label">Label
            <input className="field-input" value={selectedArea.label} onChange={(event) => updateArea(selectedArea.id, { label: event.target.value })} />
          </label>
          <label className="field-label">Border style
            <select className="field-input" value={selectedArea.lineStyle} onChange={(event) => updateArea(selectedArea.id, { lineStyle: event.target.value as 'solid' | 'dashed' })}>
              <option value="solid">Solid</option>
              <option value="dashed">Dashed</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="field-label">X
              <input className="field-input" type="number" value={Math.round(selectedArea.positionX)} onChange={(event) => updateArea(selectedArea.id, { positionX: Number(event.target.value) })} />
            </label>
            <label className="field-label">Y
              <input className="field-input" type="number" value={Math.round(selectedArea.positionY)} onChange={(event) => updateArea(selectedArea.id, { positionY: Number(event.target.value) })} />
            </label>
            <label className="field-label">Width
              <input className="field-input" type="number" min="60" value={Math.round(selectedArea.width)} onChange={(event) => updateArea(selectedArea.id, { width: Math.max(60, Number(event.target.value)) })} />
            </label>
            <label className="field-label">Height
              <input className="field-input" type="number" min="40" value={Math.round(selectedArea.height)} onChange={(event) => updateArea(selectedArea.id, { height: Math.max(40, Number(event.target.value)) })} />
            </label>
          </div>
          <button
            className="mt-2 h-9 w-full rounded border border-red-900/70 text-xs text-red-400 hover:bg-red-950/40"
            onClick={() => removeArea(selectedArea.id)}
          >Delete area</button>
        </>
      ) : (
        <>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Project</h2>
          {([
            ['name', 'Name'], ['venue', 'Venue'], ['date', 'Date'], ['client', 'Client']
          ] as const).map(([field, label]) => (
            <label className="field-label" key={field}>{label}
              <input className="field-input" type={field === 'date' ? 'date' : 'text'} value={project[field] ?? ''} onChange={(event) => updateProjectField(field, event.target.value)} />
            </label>
          ))}
          <label className="field-label">Notes
            <textarea className="field-input min-h-24 resize-y" value={project.notes ?? ''} onChange={(event) => updateProjectField('notes', event.target.value)} />
          </label>
          <label className="field-label">Company logo
            <input
              className="mt-1 w-full text-xs text-slate-400 file:mr-2 file:rounded file:border-0 file:bg-signal file:px-2 file:py-1.5 file:text-xs file:text-ink"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => updateProjectField('logoDataUrl', String(reader.result));
                reader.readAsDataURL(file);
              }}
            />
          </label>
        </>
      )}
    </aside>
  );
}
