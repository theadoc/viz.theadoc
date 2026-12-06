import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { VizNode as Viz } from '../graph.ts';
import { ParamForm } from '../ParamForm.tsx';
import { EagerContext, useStore, useValues } from '../store.ts';
import { VizFrame } from '../VizFrame.tsx';

export type VizFlowNode = Node<{ viz: Viz }, 'viz'>;

/** Title, insight, the live viz and its form, always visible. ⤢ enlarges it. */
export function VizNode({ data: { viz } }: NodeProps<VizFlowNode>) {
  const store = useStore();
  const values = useValues(viz.id);
  const wrap = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const [overlay, setOverlay] = useState(false);
  const eager = useContext(EagerContext);
  const set = (patch: Record<string, unknown>) => store.set(viz.id, patch);

  useEffect(() => {
    const changed = () => setFull(document.fullscreenElement === wrap.current);
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);

  // Element fullscreen keeps the frame where it is, with its inner state. Where
  // a browser lacks it (iPhone Safari), an overlay shows a new frame instead.
  const enlarge = () => {
    if (full) void document.exitFullscreen();
    else if (document.fullscreenEnabled && wrap.current) void wrap.current.requestFullscreen();
    else setOverlay(true);
  };

  return (
    <div ref={wrap} className="viz-node grid w-[420px] gap-2 rounded-xl border border-line bg-surface p-3 shadow-sm">
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <Header viz={viz} full={full} onEnlarge={enlarge} />
      <div className="nodrag nowheel nopan contents">
        <VizFrame viz={viz} values={values} onSet={set} lazy={!eager} />
      </div>
      <ParamForm viz={viz} values={values} onChange={set} className="nodrag nowheel nopan" />
      <Handle type="source" position={Position.Right} isConnectable={false} />
      {overlay && createPortal(
        <div className="viz-overlay fixed inset-0 z-50" role="dialog" aria-label={viz.title}>
          <Header viz={viz} full onEnlarge={() => setOverlay(false)} />
          <VizFrame viz={viz} values={values} onSet={set} />
          <ParamForm viz={viz} values={values} onChange={set} />
        </div>,
        document.body,
      )}
    </div>
  );
}

export function Header({ viz, full, onEnlarge }: { viz: Viz; full: boolean; onEnlarge?: () => void }) {
  return (
    <header className="drag-handle flex cursor-grab items-start gap-2">
      <div className="min-w-0 flex-1">
        <h2 className="m-0 text-sm font-semibold"><a href={`/v/${viz.id}/`} className="nodrag text-inherit no-underline hover:underline">{viz.title}</a></h2>
        <p className="m-0 text-xs text-muted">{viz.insight}</p>
      </div>
      {onEnlarge && (
        <button
          type="button" onClick={onEnlarge} aria-label={full ? 'Back to the graph' : 'Enlarge'}
          title={full ? 'Back to the graph' : 'Enlarge'}
          className="nodrag rounded border border-line px-1.5 text-base leading-6 hover:bg-tint"
        >
          {full ? '✕' : '⤢'}
        </button>
      )}
    </header>
  );
}
