// One step of a question told in order: its viz and form, mounted only while
// the step is within a screen of the viewport, so a long question keeps few
// frames alive. With ?preview only the first steps mount, at once, for the
// index picture.
import { useEffect, useRef, useState } from 'react';
import type { VizNode } from './graph.ts';
import type { Values } from './params.ts';
import { VizPage } from './VizPage.tsx';

export function StepViz({ viz, values, inPreview }: { viz: VizNode; values: Values; inPreview: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const preview = document.documentElement.classList.contains('preview');
  const [near, setNear] = useState(preview && inPreview);
  useEffect(() => {
    if (preview || !box.current) return;
    const root = box.current.closest('.steps');
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { root, rootMargin: '100% 0px' });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [preview]);
  return (
    <div ref={box} className="step-viz">
      {near && <VizPage viz={viz} initial={values} syncAddress={false} openAlone={!preview} />}
    </div>
  );
}
