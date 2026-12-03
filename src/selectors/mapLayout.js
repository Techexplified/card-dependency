import { MAP_LAYOUT_CONFIG } from '../config/dependencyMap.js';

/**
 * Builds a horizontal-tangent cubic Bezier SVG path string from source right-middle
 * to target left-middle.
 */
function buildBezierEdgePath(from, to) {
  const dx = (to.x - from.x) * 0.5;
  return `M ${from.x} ${from.y} C ${from.x + dx} ${from.y}, ${to.x - dx} ${to.y}, ${to.x} ${to.y}`;
}

/**
 * Pure deterministic 3-column DAG neighborhood layout for Dependency Map.
 * Columns: blockers (left), selected card (center), dependents (right),
 * all vertically centered around the selected node.
 */
export function computeLayout({
  blockerCount = 0,
  dependentCount = 0,
  nodeW = MAP_LAYOUT_CONFIG.nodeWidth,
  nodeH = MAP_LAYOUT_CONFIG.nodeHeight,
  gapX = MAP_LAYOUT_CONFIG.gapX,
  gapY = MAP_LAYOUT_CONFIG.gapY,
} = {}) {
  const safeBlockers = Math.max(0, blockerCount);
  const safeDependents = Math.max(0, dependentCount);

  const blockerX = 0;
  const selectedX = nodeW + gapX;
  const dependentX = 2 * (nodeW + gapX);

  const blockerColH =
    safeBlockers > 0 ? safeBlockers * nodeH + (safeBlockers - 1) * gapY : 0;
  const dependentColH =
    safeDependents > 0 ? safeDependents * nodeH + (safeDependents - 1) * gapY : 0;

  const maxH = Math.max(nodeH, blockerColH, dependentColH);

  const selectedY = (maxH - nodeH) / 2;
  const blockerStartY = (maxH - blockerColH) / 2;
  const dependentStartY = (maxH - dependentColH) / 2;

  const selected = {
    x: selectedX,
    y: selectedY,
    width: nodeW,
    height: nodeH,
  };

  const selectedLeft = {
    x: selected.x,
    y: selected.y + nodeH / 2,
  };
  const selectedRight = {
    x: selected.x + nodeW,
    y: selected.y + nodeH / 2,
  };

  const blockers = [];
  const blockerEdges = [];
  for (let i = 0; i < safeBlockers; i += 1) {
    const x = blockerX;
    const y = blockerStartY + i * (nodeH + gapY);
    blockers.push({ index: i, x, y, width: nodeW, height: nodeH });

    const from = { x: x + nodeW, y: y + nodeH / 2 };
    const to = { ...selectedLeft };
    blockerEdges.push({
      index: i,
      side: 'blocker',
      from,
      to,
      d: buildBezierEdgePath(from, to),
    });
  }

  const dependents = [];
  const dependentEdges = [];
  for (let i = 0; i < safeDependents; i += 1) {
    const x = dependentX;
    const y = dependentStartY + i * (nodeH + gapY);
    dependents.push({ index: i, x, y, width: nodeW, height: nodeH });

    const from = { ...selectedRight };
    const to = { x, y: y + nodeH / 2 };
    dependentEdges.push({
      index: i,
      side: 'dependent',
      from,
      to,
      d: buildBezierEdgePath(from, to),
    });
  }

  const minX = safeBlockers > 0 ? blockerX : selectedX;
  const maxX = (safeDependents > 0 ? dependentX : selectedX) + nodeW;
  const minY = 0;
  const maxY = maxH;

  return {
    selected,
    blockers,
    dependents,
    blockerEdges,
    dependentEdges,
    edges: [...blockerEdges, ...dependentEdges],
    bounds: {
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
    },
  };
}
