import { useEffect, useState } from 'react';

export type TooltipState = {
  content: string;
  x: number;
  y: number;
};

const WIDTH = 720;
const OFFSET = 16;

/**
 * 悬浮时在对应按钮正下方完整显示固定模板原文；
 * 靠近视口边缘时自动调整位置。
 */
type Props = {
  state: TooltipState | null;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
};

export function TemplateTooltip({
  state,
  onMouseEnter,
  onMouseLeave,
}: Props) {
  const [viewport, setViewport] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const update = () =>
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  if (!state || !viewport.w) return null;

  const width = Math.min(WIDTH, viewport.w - OFFSET * 2);
  const x = Math.min(
    Math.max(OFFSET, state.x),
    viewport.w - width - OFFSET,
  );
  const y = Math.min(state.y + 8, viewport.h - OFFSET);
  const availableHeight = Math.max(120, viewport.h - y - OFFSET);

  return (
    <div
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className="fixed z-50 pointer-events-auto rounded-xl border-4 border-black bg-[#1E1E1E] shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] overflow-hidden"
      style={{ left: x, top: y, width, maxHeight: availableHeight }}
    >
      <div className="px-4 py-2 bg-[#FFD700] border-b-4 border-black text-[10px] font-black uppercase tracking-[0.2em] text-black">
        该模板的系统提示词原文
      </div>
      <pre
        className="p-5 text-xs leading-relaxed font-mono text-slate-200 whitespace-pre-wrap overflow-y-auto"
        style={{ maxHeight: availableHeight - 42 }}
      >
        {state.content}
      </pre>
    </div>
  );
}
