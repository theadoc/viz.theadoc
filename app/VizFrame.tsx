// A viz in a sandboxed frame. It gets an opaque origin, so a viz, hand-written
// or generated, cannot reach the host. See doc/frame.md.
import { useContext, useEffect, useRef, useState } from 'react';
import type { VizNode } from './graph.ts';
import { toQuery, type Values } from './params.ts';
import { PlacedContext } from './store.ts';

type Props = {
  viz: VizNode;
  values: Values;
  onSet: (patch: Record<string, unknown>) => void;
  /** Create the frame only once it first scrolls into view. */
  lazy?: boolean;
  /** The built frame; `/frames/<id>.html` unless the viz is a draft. */
  frameSrc?: string;
};

export function VizFrame({ viz, values, onSet, lazy = false, frameSrc = `/frames/${viz.id}.html` }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const placed = useContext(PlacedContext);
  const [src, setSrc] = useState<string>();
  const [visible, setVisible] = useState(!lazy);
  const [failed, setFailed] = useState<string>();
  const latest = useRef({ values, onSet });
  latest.current = { values, onSet };

  const post = (message: object) => frame.current?.contentWindow?.postMessage(message, '*');

  // The first values go in the address, so the viz draws them from the start.
  useEffect(() => {
    if (!visible || src) return;
    setSrc(`${frameSrc}#${toQuery(viz.params, latest.current.values)}`);
  }, [visible, src, viz, frameSrc]);

  useEffect(() => {
    const element = box.current;
    if (!lazy || !element || !placed) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(element);
    return () => observer.disconnect();
  }, [lazy, placed]);

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      const message = event.data;
      if (message?.type === 'viz:ready') {
        post({ type: 'viz:state', values: latest.current.values });
      } else if (message?.type === 'viz:set' && message.values && typeof message.values === 'object') {
        latest.current.onSet(message.values);
      } else if (message?.type === 'viz:failed') {
        setFailed(String(message.message ?? ''));
      }
    };
    addEventListener('message', receive);
    return () => removeEventListener('message', receive);
  }, []);

  useEffect(() => { post({ type: 'viz:state', values }); }, [values]);
  useEffect(() => { post({ type: 'viz:visible', visible }); }, [visible]);

  return (
    <div ref={box} className="frame-box relative h-[270px] overflow-hidden rounded-md border border-line bg-white">
      {src && (
        <iframe
          ref={frame}
          src={src}
          sandbox="allow-scripts"
          title={viz.title}
          className="block h-full w-full border-0"
        />
      )}
      {failed !== undefined && (
        <p className="absolute inset-x-0 bottom-0 m-0 bg-error px-2 py-1 text-xs text-white" title={failed}>
          This visualization stopped working.
        </p>
      )}
    </div>
  );
}
