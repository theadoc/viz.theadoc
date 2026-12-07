import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { VizNode as Viz } from '../graph.ts';
import { ParamForm } from '../ParamForm.tsx';
import { EagerContext, OpenedContext, useStore, useValues } from '../store.ts';
import { VizFrame } from '../VizFrame.tsx';

export type VizFlowNode = Node<{ viz: Viz }, 'viz'>;

/** Insight, the live viz and its form, always visible. ⤢ enlarges it. */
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
      <Header viz={viz} full={full} onEnlarge={enlarge} closable />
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

type HeaderProps = { viz: Viz; full: boolean; onEnlarge?: () => void; closable?: boolean };

export function Header({ viz, full, onEnlarge, closable = false }: HeaderProps) {
  const { opened, close } = useContext(OpenedContext);
  return (
    <header className="drag-handle flex cursor-grab items-start gap-2">
      <p className="m-0 min-w-0 flex-1 text-sm">
        <a href={`/v/${viz.id}/`} className="nodrag text-inherit no-underline hover:underline">{viz.insight}</a>
      </p>
      {onEnlarge && (
        <button
          type="button" onClick={onEnlarge} aria-label={full ? 'Back to the graph' : 'Enlarge'}
          title={full ? 'Back to the graph' : 'Enlarge'}
          className="nodrag rounded border border-line px-1.5 text-base leading-6 hover:bg-tint"
        >
          {full ? '✕' : '⤢'}
        </button>
      )}
      {closable && !full && opened.has(viz.id) && <CloseButton onClose={() => close(viz.id)} />}
    </header>
  );
}

/** Shrinks a node the reader opened back into the faint ones around it. */
export function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button" onClick={onClose} aria-label="Shrink" title="Shrink"
      className="nodrag rounded border border-line px-1.5 text-base leading-6 hover:bg-tint"
    >
      −
    </button>
  );
}
