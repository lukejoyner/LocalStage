import { NodeResizer, type Node, type NodeProps } from '@xyflow/react';
import type { CanvasArea } from '@stageplot/shared';

type AreaNodeData = {
  area: CanvasArea;
  preview?: boolean;
};

type AreaFlowNode = Node<AreaNodeData, 'area'>;

export function AreaNode({ id, data, selected }: NodeProps<AreaFlowNode>) {
  const { area, preview } = data;

  return (
    <div
      className="area-node-visual relative h-full w-full rounded-xl"
      style={{
        border: `2px ${area.lineStyle} ${selected ? '#45a29e' : '#327e7b'}`,
        background: 'transparent',
        opacity: preview ? 0.7 : 1
      }}
    >
      <NodeResizer
        isVisible={selected && !preview}
        minWidth={60}
        minHeight={40}
        color="#45a29e"
        lineStyle={{ borderStyle: area.lineStyle }}
        handleStyle={{ width: 8, height: 8, border: '1px solid #101318' }}
      />
      <div className="area-node-label absolute left-2 top-1 rounded px-2 py-0.5 text-xs font-medium text-[#8de0d4]">
        {area.label || 'Area'}
      </div>
    </div>
  );
}
