import { BaseEdge, type Edge, type EdgeProps } from '@xyflow/react';
import type { OrthogonalRoutePoint } from '@stageplot/shared';

type OrthogonalEdgeData = { path?: OrthogonalRoutePoint[] };
type OrthogonalEdgeDefinition = Edge<OrthogonalEdgeData, 'orthogonal'>;

export function OrthogonalEdge({
  id,
  data,
  markerStart,
  markerEnd,
  interactionWidth,
  style,
  label,
  labelStyle,
  labelShowBg,
  labelBgStyle
}: EdgeProps<OrthogonalEdgeDefinition>) {
  const points = data?.path;
  if (!points?.length) return null;
  const path = points.map((point, index) =>
    `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`
  ).join(' ');
  const labelSegment = points.slice(1).reduce<{ start: OrthogonalRoutePoint; end: OrthogonalRoutePoint; length: number } | null>((longest, end, index) => {
    const start = points[index];
    const length = Math.abs(end.x - start.x) + Math.abs(end.y - start.y);
    return !longest || length > longest.length ? { start, end, length } : longest;
  }, null);
  const labelX = labelSegment ? (labelSegment.start.x + labelSegment.end.x) / 2 : points[0].x;
  const labelY = labelSegment ? (labelSegment.start.y + labelSegment.end.y) / 2 : points[0].y;

  return (
    <BaseEdge
      id={id}
      path={path}
      markerStart={markerStart}
      markerEnd={markerEnd}
      interactionWidth={interactionWidth}
      style={style}
      label={label}
      labelX={labelX}
      labelY={labelY}
      labelStyle={labelStyle}
      labelShowBg={labelShowBg}
      labelBgStyle={labelBgStyle}
    />
  );
}
