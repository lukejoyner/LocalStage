import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { Equipment } from '@stageplot/shared';

export function EquipmentNode({ data, selected }: NodeProps) {
  const equipment = data.equipment as Equipment;
  const inputPosition = equipment.inputSide === 'right' ? Position.Right : Position.Left;
  const outputPosition = equipment.outputSide === 'left' ? Position.Left : Position.Right;
  const inputLabelClass = equipment.inputSide === 'right'
    ? 'left-full ml-3 text-amber-200'
    : 'right-full mr-3 text-amber-200';
  const outputLabelClass = equipment.outputSide === 'left'
    ? 'right-full mr-3 text-[#45a29e]'
    : 'left-full ml-3 text-[#45a29e]';

  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-visible rounded border bg-[#20262e] px-2 ${selected ? 'border-signal shadow-[0_0_0_1px_#45a29e]' : 'border-[#566170]'}`}
    >
      {equipment.imageDataUrl ? (
        <div className="flex h-full w-full min-w-0 flex-col items-center justify-center gap-1 py-1">
          <img className="h-[55%] max-h-14 w-[70%] object-contain" src={equipment.imageDataUrl} alt="" />
          <div className="min-w-0 max-w-full text-center">
            <div className="truncate text-[11px] font-semibold text-slate-100">{equipment.name}</div>
            {equipment.model && <div className="truncate text-[9px] text-slate-400">{equipment.model}</div>}
          </div>
        </div>
      ) : (
        <div className="min-w-0 text-center">
          <div className="text-[10px] uppercase text-signal">{equipment.category}</div>
          <div className="truncate text-xs font-semibold text-slate-100">{equipment.name}</div>
          {equipment.model && <div className="mt-1 truncate text-[10px] text-slate-400">{equipment.model}</div>}
        </div>
      )}

      {equipment.connectors.map((connector, index) => {
        const top = `${((index + 1) / (equipment.connectors.length + 1)) * 100}%`;
        return (
          <div key={connector.id}>
            {connector.kind === 'trunk' && (
              <span className="equipment-node-label pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 rounded bg-amber-700 px-1 text-[8px] text-amber-50">
                TRUNK {connector.trunkChannels || 0}
              </span>
            )}
            {(connector.direction === 'input' || connector.direction === 'bidirectional') && (
              <span
                className={`equipment-node-label pointer-events-none absolute ${inputLabelClass} -translate-y-1/2 whitespace-nowrap rounded bg-[#101318]/95 px-1.5 py-0.5 text-[8px]`}
                style={{ top }}
              >
                {connector.label} · {connector.connectorType}
              </span>
            )}
            {(connector.direction === 'output' || connector.direction === 'bidirectional') && (
              <Handle
                type="source"
                position={outputPosition}
                id={`${connector.id}:source`}
                style={{ top, background: '#45a29e', width: 10, height: 10, border: '2px solid #101318' }}
                title={`${connector.label} (${connector.connectorType})`}
              />
            )}
            {(connector.direction === 'output' || connector.direction === 'bidirectional') && (
              <span
                className={`equipment-node-label pointer-events-none absolute ${outputLabelClass} -translate-y-1/2 whitespace-nowrap rounded bg-[#101318]/95 px-1.5 py-0.5 text-[8px]`}
                style={{ top }}
              >
                {connector.label} · {connector.connectorType}
              </span>
            )}
            {(connector.direction === 'input' || connector.direction === 'bidirectional') && (
              <Handle
                type="target"
                position={inputPosition}
                id={`${connector.id}:target`}
                style={{ top, background: '#d6a84b', width: 10, height: 10, border: '2px solid #101318' }}
                title={`${connector.label} (${connector.connectorType})`}
              />
            )}
          </div>
        );
      })}

    </div>
  );
}
