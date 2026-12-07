import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { useContext } from 'react';
import type { QuestionNode as Question } from '../graph.ts';
import { OpenedContext } from '../store.ts';
import { CloseButton } from './VizNode.tsx';

export type QuestionFlowNode = Node<{ question: Question }, 'question'>;

export function QuestionNode({ data: { question } }: NodeProps<QuestionFlowNode>) {
  const { opened, close } = useContext(OpenedContext);
  return (
    <div className="drag-handle flex w-[260px] cursor-grab items-start gap-2 rounded-2xl border-2 border-accent bg-tint px-4 py-3">
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <h2 className="m-0 min-w-0 flex-1 text-base font-semibold">
        <a href={`/q/${question.id}/`} className="nodrag text-accent no-underline hover:underline">{question.title}</a>
      </h2>
      {opened.has(question.id) && <CloseButton onClose={() => close(question.id)} />}
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  );
}
