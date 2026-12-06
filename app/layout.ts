// Places nodes in layers along one-way arrows: what builds on something on the
// left, what it builds on to the right, so a question comes before its answers. Two-way arrows and plain lines do not move anything.
// Everything else about the graph is independent of this, so a different
// layout can replace it.
import ELK from 'elkjs/lib/elk.bundled.js';
import type { GraphEdge } from './graph.ts';

const elk = new ELK();

export type Box = { id: string; width: number; height: number };

export async function layout(boxes: Box[], edges: GraphEdge[]) {
  const ids = new Set(boxes.map(box => box.id));
  const result = await elk.layout({
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.spacing.nodeNode': '48',
      'elk.layered.spacing.nodeNodeBetweenLayers': '120',
      'elk.spacing.componentComponent': '96',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
    },
    children: boxes.map(box => ({ ...box })),
    edges: edges
      .filter(edge => edge.arrows === 'forward' && ids.has(edge.source) && ids.has(edge.target))
      .map(edge => ({ id: edge.id, sources: [edge.source], targets: [edge.target] })),
  });
  return new Map((result.children ?? []).map(child => [child.id, { x: child.x ?? 0, y: child.y ?? 0 }]));
}
