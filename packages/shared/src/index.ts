export type EquipmentCategory = 'Audio' | 'Video' | 'Lighting' | 'Network';

export type ConnectorDirection = 'input' | 'output' | 'bidirectional';
export type ConnectorKind = 'standard' | 'trunk';
export type ConnectorSide = 'left' | 'right';

export interface Connector {
  id: string;
  equipmentId: string;
  label: string;
  connectorType: string;
  direction: ConnectorDirection;
  kind?: ConnectorKind;
  trunkChannels?: number;
}

export interface Equipment {
  id: string;
  name: string;
  category: EquipmentCategory;
  equipmentType: string;
  manufacturer: string;
  model: string;
  positionX: number;
  positionY: number;
  rotation: number;
  inputSide: ConnectorSide;
  outputSide: ConnectorSide;
  width: number;
  height: number;
  notes: string;
  imageDataUrl?: string;
  connectors: Connector[];
}

export interface Connection {
  id: string;
  sourceEquipment: string;
  sourceConnector: string;
  destinationEquipment: string;
  destinationConnector: string;
  cableType: string;
  signalType: string;
  label: string;
}

export interface PatchEntry {
  id: string;
  channelNumber: string;
  source: string;
  destination: string;
  cableType: string;
  signalType: string;
  notes: string;
}

export interface CanvasArea {
  id: string;
  label: string;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  lineStyle: 'solid' | 'dashed';
}

export interface OrthogonalRouteInput {
  id: string;
  sourceX: number;
  sourceY: number;
  sourceSide?: ConnectorSide;
  targetX: number;
  targetY: number;
  targetSide?: ConnectorSide;
}

export interface OrthogonalObstacleInput {
  id: string;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
}

export interface OrthogonalRoutePoint {
  x: number;
  y: number;
}

export type CableColorMap = Record<string, string>;

export const CABLE_COLOR_PALETTE = [
  '#45A29E',
  '#2563EB',
  '#EA580C',
  '#9333EA',
  '#CA8A04',
  '#16A34A',
  '#DB2777',
  '#0891B2',
  '#DC2626',
  '#4D7C0F',
  '#0F766E',
  '#1D4ED8',
  '#C2410C',
  '#7E22CE',
  '#A16207',
  '#15803D',
  '#BE185D',
  '#0E7490'
];

export function getCableTypeLabel(cableType: string): string {
  return cableType.trim() || 'Unspecified';
}

export function getCableTypeKey(cableType: string): string {
  return getCableTypeLabel(cableType).toUpperCase();
}

export function getDefaultCableColor(cableType: string): string {
  const key = getCableTypeKey(cableType).replace(/[\s_-]/g, '');
  if (key.startsWith('XLR')) return '#45A29E';
  if (key.includes('SDI') || key === 'BNC') return '#2563EB';
  if (key.includes('HDMI') || key.includes('DISPLAYPORT')) return '#9333EA';
  if (key.includes('DMX')) return '#EA580C';
  if (key.includes('POWER')) return '#CA8A04';
  if (key.includes('ETHER') || key.includes('ETHERNET') || key.startsWith('CAT')) return '#16A34A';
  if (key.includes('MADI')) return '#DB2777';
  if (key.includes('USB')) return '#0891B2';
  if (key.includes('AES')) return '#DC2626';

  let hash = 0;
  for (const character of key) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return CABLE_COLOR_PALETTE[hash % CABLE_COLOR_PALETTE.length];
}

export function getCableColor(cableType: string, cableColors: Readonly<CableColorMap> = {}): string {
  const color = cableColors[getCableTypeKey(cableType)];
  if (color === undefined) return getDefaultCableColor(cableType);
  if (!/^#[0-9a-f]{6}$/i.test(color)) {
    throw new RangeError(`Cable color for "${getCableTypeLabel(cableType)}" must be a six-digit hex color.`);
  }
  return color;
}

interface RoutedSegment {
  start: OrthogonalRoutePoint;
  end: OrthogonalRoutePoint;
}

export function allocateOrthogonalLaneXs(
  routes: readonly OrthogonalRouteInput[],
  minimumSpacing: number
): Map<string, number> {
  if (!Number.isFinite(minimumSpacing) || minimumSpacing < 0) {
    throw new RangeError('Minimum lane spacing must be a non-negative number.');
  }

  const assigned: Array<{ laneX: number; minY: number; maxY: number }> = [];
  const orderedRoutes = [...routes].sort((a, b) => {
    const midpointA = (a.sourceX + a.targetX) / 2;
    const midpointB = (b.sourceX + b.targetX) / 2;
    return midpointA - midpointB ||
      Math.min(a.sourceY, a.targetY) - Math.min(b.sourceY, b.targetY) ||
      a.id.localeCompare(b.id);
  });
  const lanes = new Map<string, number>();

  for (const route of orderedRoutes) {
    const minX = Math.min(route.sourceX, route.targetX);
    const maxX = Math.max(route.sourceX, route.targetX);
    const midpointX = (route.sourceX + route.targetX) / 2;
    const minY = Math.min(route.sourceY, route.targetY);
    const maxY = Math.max(route.sourceY, route.targetY);
    const candidates = [midpointX];

    if (minimumSpacing > 0) {
      for (let distance = minimumSpacing; distance <= maxX - minX; distance += minimumSpacing) {
        if (midpointX + distance <= maxX) candidates.push(midpointX + distance);
        if (midpointX - distance >= minX) candidates.push(midpointX - distance);
      }
    }

    candidates.sort((a, b) => Math.abs(a - midpointX) - Math.abs(b - midpointX) || a - b);
    const overlappingRoutes = assigned.filter((lane) => minY <= lane.maxY && lane.minY <= maxY);
    const laneX = candidates.find((candidate) =>
      overlappingRoutes.every((lane) => Math.abs(candidate - lane.laneX) >= minimumSpacing)
    ) ?? candidates.reduce((best, candidate) => {
      const candidateClearance = overlappingRoutes.length
        ? Math.min(...overlappingRoutes.map((lane) => Math.abs(candidate - lane.laneX)))
        : Number.POSITIVE_INFINITY;
      const bestClearance = overlappingRoutes.length
        ? Math.min(...overlappingRoutes.map((lane) => Math.abs(best - lane.laneX)))
        : Number.POSITIVE_INFINITY;
      return candidateClearance > bestClearance ||
        (candidateClearance === bestClearance && Math.abs(candidate - midpointX) < Math.abs(best - midpointX))
        ? candidate
        : best;
    });

    lanes.set(route.id, laneX);
    assigned.push({ laneX, minY, maxY });
  }

  return lanes;
}

export function allocateOrthogonalLaneYs(
  routes: readonly OrthogonalRouteInput[],
  minimumSpacing: number
): Map<string, number> {
  if (!Number.isFinite(minimumSpacing) || minimumSpacing < 0) {
    throw new RangeError('Minimum lane spacing must be a non-negative number.');
  }

  const horizontalRoutes = routes
    .filter((route) => route.sourceY === route.targetY)
    .sort((a, b) => Math.min(a.sourceX, a.targetX) - Math.min(b.sourceX, b.targetX) || a.id.localeCompare(b.id));
  const assigned: Array<{ laneY: number; minX: number; maxX: number }> = [];
  const lanes = new Map<string, number>();

  for (const route of horizontalRoutes) {
    const minX = Math.min(route.sourceX, route.targetX);
    const maxX = Math.max(route.sourceX, route.targetX);
    const overlappingRoutes = assigned.filter((lane) => minX <= lane.maxX && lane.minX <= maxX);
    const candidates = [route.sourceY];

    if (minimumSpacing > 0) {
      for (let distance = minimumSpacing; distance <= minimumSpacing * (overlappingRoutes.length + 1); distance += minimumSpacing) {
        candidates.push(route.sourceY - distance, route.sourceY + distance);
      }
    }

    candidates.sort((a, b) => Math.abs(a - route.sourceY) - Math.abs(b - route.sourceY) || a - b);
    const laneY = candidates.find((candidate) =>
      overlappingRoutes.every((lane) => Math.abs(candidate - lane.laneY) >= minimumSpacing)
    ) ?? route.sourceY;

    lanes.set(route.id, laneY);
    assigned.push({ laneY, minX, maxX });
  }

  return lanes;
}

export function routeOrthogonalConnections(
  routes: readonly OrthogonalRouteInput[],
  obstacles: readonly OrthogonalObstacleInput[],
  minimumSpacing: number
): Map<string, OrthogonalRoutePoint[]> {
  if (!Number.isFinite(minimumSpacing) || minimumSpacing < 0) {
    throw new RangeError('Minimum lane spacing must be a non-negative number.');
  }

  const clearance = Math.min(6, Math.max(2, minimumSpacing / 2));
  const expandedObstacles = obstacles.map((obstacle) => ({
    left: obstacle.positionX - clearance,
    top: obstacle.positionY - clearance,
    right: obstacle.positionX + obstacle.width + clearance,
    bottom: obstacle.positionY + obstacle.height + clearance
  }));
  const laneXs = allocateOrthogonalLaneXs(routes, minimumSpacing);
  const laneYs = allocateOrthogonalLaneYs(routes, minimumSpacing);
  const routed = new Map<string, OrthogonalRoutePoint[]>();
  const routedSegments: RoutedSegment[] = [];
  const orderedRoutes = [...routes].sort((a, b) =>
    a.sourceY - b.sourceY ||
    a.targetY - b.targetY ||
    a.sourceX - b.sourceX ||
    a.targetX - b.targetX ||
    a.id.localeCompare(b.id)
  );

  for (const route of orderedRoutes) {
    const sourceStub = {
      x: route.sourceX + (route.sourceSide === 'left' ? -clearance : clearance),
      y: route.sourceY
    };
    const targetStub = {
      x: route.targetX + (route.targetSide === 'right' ? clearance : -clearance),
      y: route.targetY
    };
    const outerPadding = Math.max(24, minimumSpacing * 4);
    const routeBounds = {
      left: Math.min(sourceStub.x, targetStub.x) - outerPadding,
      top: Math.min(sourceStub.y, targetStub.y) - outerPadding,
      right: Math.max(sourceStub.x, targetStub.x) + outerPadding,
      bottom: Math.max(sourceStub.y, targetStub.y) + outerPadding
    };
    const relevantObstacles = expandedObstacles.filter((obstacle) =>
      obstacle.left <= routeBounds.right && obstacle.right >= routeBounds.left &&
      obstacle.top <= routeBounds.bottom && obstacle.bottom >= routeBounds.top
    );
    const relevantSegments = routedSegments.filter((segment) => {
      const left = Math.min(segment.start.x, segment.end.x);
      const right = Math.max(segment.start.x, segment.end.x);
      const top = Math.min(segment.start.y, segment.end.y);
      const bottom = Math.max(segment.start.y, segment.end.y);
      return left <= routeBounds.right && right >= routeBounds.left &&
        top <= routeBounds.bottom && bottom >= routeBounds.top;
    });
    const allX = [
      ...relevantObstacles.flatMap((obstacle) => [obstacle.left, obstacle.right]),
      route.sourceX,
      route.targetX,
      sourceStub.x,
      targetStub.x,
      laneXs.get(route.id) ?? (route.sourceX + route.targetX) / 2,
      routeBounds.left,
      routeBounds.right
    ];
    const allY = [
      ...relevantObstacles.flatMap((obstacle) => [obstacle.top, obstacle.bottom]),
      route.sourceY,
      route.targetY,
      sourceStub.y,
      targetStub.y,
      routeBounds.top,
      routeBounds.bottom
    ];
    const laneY = laneYs.get(route.id);
    if (laneY !== undefined) allY.push(laneY);
    const xs = [...new Set(allX)].sort((a, b) => a - b);
    const ys = [...new Set(allY)].sort((a, b) => a - b);
    const startXIndex = xs.indexOf(sourceStub.x);
    const startYIndex = ys.indexOf(sourceStub.y);
    const targetXIndex = xs.indexOf(targetStub.x);
    const targetYIndex = ys.indexOf(targetStub.y);
    const startState = (startYIndex * xs.length + startXIndex) * 3;
    const targetCell = targetYIndex * xs.length + targetXIndex;
    const distances = new Map<number, number>([[startState, 0]]);
    const previous = new Map<number, number>();
    const queue = new OrthogonalRouteQueue();
    queue.push({
      state: startState,
      cost: 0,
      priority: Math.abs(sourceStub.x - targetStub.x) + Math.abs(sourceStub.y - targetStub.y)
    });

    let targetState: number | undefined;
    while (queue.size > 0) {
      const current = queue.pop();
      if (!current || current.cost !== distances.get(current.state)) continue;
      const cell = Math.floor(current.state / 3);
      const xIndex = cell % xs.length;
      const yIndex = Math.floor(cell / xs.length);
      if (cell === targetCell) {
        targetState = current.state;
        break;
      }

      const currentX = xs[xIndex];
      const currentY = ys[yIndex];
      const neighbors: Array<{ xIndex: number; yIndex: number; direction: number }> = [];
      if (xIndex > 0) neighbors.push({ xIndex: xIndex - 1, yIndex, direction: 1 });
      if (xIndex + 1 < xs.length) neighbors.push({ xIndex: xIndex + 1, yIndex, direction: 1 });
      if (yIndex > 0) neighbors.push({ xIndex, yIndex: yIndex - 1, direction: 2 });
      if (yIndex + 1 < ys.length) neighbors.push({ xIndex, yIndex: yIndex + 1, direction: 2 });

      for (const neighbor of neighbors) {
        const nextX = xs[neighbor.xIndex];
        const nextY = ys[neighbor.yIndex];
        const isHorizontal = neighbor.direction === 1;
        if (current.state === startState && isHorizontal &&
          (route.sourceSide === 'left' ? nextX >= currentX : nextX <= currentX)) {
          continue;
        }
        if (neighbor.yIndex * xs.length + neighbor.xIndex === targetCell && isHorizontal &&
          (route.targetSide === 'right' ? nextX >= currentX : nextX <= currentX)) {
          continue;
        }
        if (isHorizontal
          ? relevantObstacles.some((obstacle) =>
            currentY > obstacle.top && currentY < obstacle.bottom &&
            Math.max(Math.min(currentX, nextX), obstacle.left) < Math.min(Math.max(currentX, nextX), obstacle.right)
          )
          : relevantObstacles.some((obstacle) =>
            currentX > obstacle.left && currentX < obstacle.right &&
            Math.max(Math.min(currentY, nextY), obstacle.top) < Math.min(Math.max(currentY, nextY), obstacle.bottom)
          )) {
          continue;
        }

        const currentDirection = current.state % 3;
        const segment = {
          start: { x: currentX, y: currentY },
          end: { x: nextX, y: nextY }
        };
        let stepCost = Math.abs(nextX - currentX) + Math.abs(nextY - currentY);
        if (currentDirection !== 0 && currentDirection !== neighbor.direction) {
          stepCost += Math.max(2, minimumSpacing / 4);
        }
        if (!isHorizontal) {
          stepCost += Math.abs(currentX - (laneXs.get(route.id) ?? currentX)) * 0.03;
        } else if (laneY !== undefined) {
          stepCost += Math.abs(currentY - laneY) * 0.03;
        }
        stepCost += routeSpacingPenalty(segment, relevantSegments, minimumSpacing);

        const nextState = (neighbor.yIndex * xs.length + neighbor.xIndex) * 3 + neighbor.direction;
        const nextCost = current.cost + stepCost;
        if (nextCost >= (distances.get(nextState) ?? Number.POSITIVE_INFINITY)) continue;
        distances.set(nextState, nextCost);
        previous.set(nextState, current.state);
        queue.push({
          state: nextState,
          cost: nextCost,
          priority: nextCost + Math.abs(nextX - targetStub.x) + Math.abs(nextY - targetStub.y)
        });
      }
    }

    const gridPath: OrthogonalRoutePoint[] = [];
    if (targetState !== undefined) {
      let state = targetState;
      while (state !== startState) {
        const cell = Math.floor(state / 3);
        gridPath.push({ x: xs[cell % xs.length], y: ys[Math.floor(cell / xs.length)] });
        const priorState = previous.get(state);
        if (priorState === undefined) break;
        state = priorState;
      }
      gridPath.push(sourceStub);
      gridPath.reverse();
      const points = simplifyOrthogonalPath([
        { x: route.sourceX, y: route.sourceY },
        ...gridPath,
        { x: route.targetX, y: route.targetY }
      ]);
      routed.set(route.id, points);
      for (let index = 1; index < points.length; index += 1) {
        routedSegments.push({ start: points[index - 1], end: points[index] });
      }
    } else {
      console.warn(`Could not find an equipment-safe orthogonal route for connection "${route.id}".`);
      routed.set(route.id, []);
    }
  }

  return routed;
}

class OrthogonalRouteQueue {
  private readonly entries: Array<{ state: number; cost: number; priority: number }> = [];

  get size() {
    return this.entries.length;
  }

  push(entry: { state: number; cost: number; priority: number }) {
    this.entries.push(entry);
    let index = this.entries.length - 1;
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (this.entries[parent].priority <= this.entries[index].priority) break;
      [this.entries[parent], this.entries[index]] = [this.entries[index], this.entries[parent]];
      index = parent;
    }
  }

  pop() {
    if (this.entries.length === 0) return undefined;
    const first = this.entries[0];
    const last = this.entries.pop();
    if (this.entries.length > 0 && last) {
      this.entries[0] = last;
      let index = 0;
      while (true) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;
        if (left < this.entries.length && this.entries[left].priority < this.entries[smallest].priority) smallest = left;
        if (right < this.entries.length && this.entries[right].priority < this.entries[smallest].priority) smallest = right;
        if (smallest === index) break;
        [this.entries[index], this.entries[smallest]] = [this.entries[smallest], this.entries[index]];
        index = smallest;
      }
    }
    return first;
  }
}

function routeSpacingPenalty(
  segment: RoutedSegment,
  routedSegments: readonly RoutedSegment[],
  minimumSpacing: number
) {
  if (minimumSpacing <= 0) return 0;
  const horizontal = segment.start.y === segment.end.y;
  const segmentMin = horizontal
    ? Math.min(segment.start.x, segment.end.x)
    : Math.min(segment.start.y, segment.end.y);
  const segmentMax = horizontal
    ? Math.max(segment.start.x, segment.end.x)
    : Math.max(segment.start.y, segment.end.y);
  let penalty = 0;

  for (const routed of routedSegments) {
    const routedHorizontal = routed.start.y === routed.end.y;
    const routedMin = horizontal
      ? Math.min(routed.start.x, routed.end.x)
      : Math.min(routed.start.y, routed.end.y);
    const routedMax = horizontal
      ? Math.max(routed.start.x, routed.end.x)
      : Math.max(routed.start.y, routed.end.y);
    const overlap = Math.min(segmentMax, routedMax) - Math.max(segmentMin, routedMin);

    if (horizontal === routedHorizontal && overlap > 0) {
      const separation = horizontal
        ? Math.abs(segment.start.y - routed.start.y)
        : Math.abs(segment.start.x - routed.start.x);
      if (separation < minimumSpacing) penalty += minimumSpacing * 4 + (minimumSpacing - separation) * 4 + overlap;
    } else if (horizontal !== routedHorizontal) {
      const horizontalSegment = horizontal ? segment : routed;
      const verticalSegment = horizontal ? routed : segment;
      const crossX = verticalSegment.start.x;
      const crossY = horizontalSegment.start.y;
      const horizontalMinX = Math.min(horizontalSegment.start.x, horizontalSegment.end.x);
      const horizontalMaxX = Math.max(horizontalSegment.start.x, horizontalSegment.end.x);
      const verticalMinY = Math.min(verticalSegment.start.y, verticalSegment.end.y);
      const verticalMaxY = Math.max(verticalSegment.start.y, verticalSegment.end.y);
      if (crossX >= horizontalMinX && crossX <= horizontalMaxX && crossY >= verticalMinY && crossY <= verticalMaxY) {
        penalty += minimumSpacing * 16;
      }
    }
  }

  return penalty;
}

function simplifyOrthogonalPath(points: OrthogonalRoutePoint[]) {
  const simplified: OrthogonalRoutePoint[] = [];
  for (const point of points) {
    const last = simplified[simplified.length - 1];
    if (last && last.x === point.x && last.y === point.y) continue;
    const beforeLast = simplified[simplified.length - 2];
    if (beforeLast && last && (
      (beforeLast.x === last.x && last.x === point.x) ||
      (beforeLast.y === last.y && last.y === point.y)
    )) {
      simplified.pop();
    }
    simplified.push(point);
  }
  return simplified;
}

export interface Project {
  id: string;
  name: string;
  venue: string;
  date: string;
  client: string;
  notes: string;
  logoDataUrl?: string;
  equipment: Equipment[];
  areas: CanvasArea[];
  connections: Connection[];
  patchEntries: PatchEntry[];
  updatedAt?: string;
  createdAt?: string;
}

export interface EquipmentTemplate {
  equipmentType: string;
  name: string;
  category: EquipmentCategory;
  manufacturer: string;
  model: string;
  width: number;
  height: number;
  imageDataUrl?: string;
  connectors: Array<Omit<Connector, 'id' | 'equipmentId'>>;
}

export const EQUIPMENT_CATALOG: EquipmentTemplate[] = [
  { equipmentType: 'mixing-console', name: 'Mixing Console', category: 'Audio', manufacturer: '', model: '', width: 180, height: 90, connectors: [{ label: 'Network', connectorType: 'Ethernet', direction: 'bidirectional' }, { label: 'Audio Out', connectorType: 'MADI', direction: 'output' }] },
  { equipmentType: 'stage-box', name: 'Stage Box', category: 'Audio', manufacturer: '', model: '', width: 130, height: 80, connectors: [{ label: 'Input 1', connectorType: 'XLR', direction: 'input' }, { label: 'Output', connectorType: 'EtherCON', direction: 'output' }] },
  { equipmentType: 'microphone', name: 'Microphone', category: 'Audio', manufacturer: '', model: '', width: 80, height: 60, connectors: [{ label: 'Mic', connectorType: 'XLR', direction: 'output' }] },
  { equipmentType: 'di-box', name: 'DI Box', category: 'Audio', manufacturer: '', model: '', width: 90, height: 60, connectors: [{ label: 'Input', connectorType: '1/4"', direction: 'input' }, { label: 'Output', connectorType: 'XLR', direction: 'output' }] },
  { equipmentType: 'speaker', name: 'Speaker', category: 'Audio', manufacturer: '', model: '', width: 90, height: 110, connectors: [{ label: 'Input', connectorType: 'NL4', direction: 'input' }] },
  { equipmentType: 'switcher', name: 'Video Switcher', category: 'Video', manufacturer: '', model: '', width: 170, height: 90, connectors: [{ label: 'Input', connectorType: 'SDI', direction: 'input' }, { label: 'Program', connectorType: 'SDI', direction: 'output' }] },
  { equipmentType: 'camera', name: 'Camera', category: 'Video', manufacturer: '', model: '', width: 100, height: 80, connectors: [{ label: 'Video', connectorType: 'SDI', direction: 'output' }] },
  { equipmentType: 'projector', name: 'Projector', category: 'Video', manufacturer: '', model: '', width: 130, height: 90, connectors: [{ label: 'Input', connectorType: 'HDMI', direction: 'input' }] },
  { equipmentType: 'lighting-console', name: 'Lighting Console', category: 'Lighting', manufacturer: '', model: '', width: 170, height: 90, connectors: [{ label: 'DMX Out', connectorType: 'XLR5', direction: 'output' }, { label: 'Network', connectorType: 'Ethernet', direction: 'bidirectional' }] },
  { equipmentType: 'moving-light', name: 'Moving Light', category: 'Lighting', manufacturer: '', model: '', width: 90, height: 90, connectors: [{ label: 'DMX', connectorType: 'XLR5', direction: 'input' }, { label: 'Power', connectorType: 'PowerCON', direction: 'input' }] },
  { equipmentType: 'switch', name: 'Network Switch', category: 'Network', manufacturer: '', model: '', width: 150, height: 75, connectors: [{ label: 'Port 1', connectorType: 'EtherCON', direction: 'bidirectional' }, { label: 'Port 2', connectorType: 'EtherCON', direction: 'bidirectional' }] },
  { equipmentType: 'router', name: 'Router', category: 'Network', manufacturer: '', model: '', width: 130, height: 75, connectors: [{ label: 'WAN', connectorType: 'Ethernet', direction: 'bidirectional' }, { label: 'LAN', connectorType: 'Ethernet', direction: 'bidirectional' }] }
];
