import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { QuestionNode as Question } from '../graph.ts';

export type QuestionFlowNode = Node<{ question: Question }, 'question'>;

export function QuestionNode({ data: { question } }: NodeProps<QuestionFlowNode>) {
  return (
    <div className="drag-handle w-[260px] cursor-grab rounded-2xl border-2 border-accent bg-tint px-4 py-3">
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <h2 className="m-0 text-base font-semibold text-accent">{question.title}</h2>
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  );
}
