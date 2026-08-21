import { Thermometer } from 'lucide-react';
import { MODEL_OPTIONS } from '../../lib/models';
import {
  PRESET_PROMPT_TYPES,
  PROMPT_TEMPLATES,
  resolveSystemPrompt,
  type PromptType,
} from '../../lib/prompt-templates';
import type { Settings } from '../hooks/useSettings';
import type { TooltipState } from './TemplateTooltip';

const TABS = PRESET_PROMPT_TYPES.map((type) => ({
    value: type as PromptType,
    label: PROMPT_TEMPLATES[type].label,
    description: PROMPT_TEMPLATES[type].description,
  }));

type Props = {
  settings: Settings;
  disabled: boolean;
  onChange: (patch: Partial<Settings>) => void;
  onTooltipChange: (state: TooltipState | null) => void;
};

export function ControlBar({
  settings,
  disabled,
  onChange,
  onTooltipChange,
}: Props) {
  const tooltipContentFor = (type: PromptType) => resolveSystemPrompt(type);

  const handleTabSelect = (type: PromptType) => {
    if (disabled || type === settings.promptType) return;

    // 切档时把温度同步到该档的推荐值，避免沿用上一档不合适的设置
    const recommended = PROMPT_TEMPLATES[type as keyof typeof PROMPT_TEMPLATES]
      .recommendedTemperature;
    onChange({ promptType: type, temperature: recommended });
  };

  return (
    <div className="brutalist-card bg-white px-6 py-4 flex flex-wrap items-center gap-x-8 gap-y-4 shrink-0">
      {/* 模板档位 */}
      <div className="flex items-center gap-3">
        <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] shrink-0">
          模板
        </span>
        <div className="flex items-center gap-2 flex-wrap">
          {TABS.map((tab) => {
            const active = settings.promptType === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                disabled={disabled}
                onClick={() => handleTabSelect(tab.value)}
                onMouseEnter={(e) =>
                  (() => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    onTooltipChange({
                      content: tooltipContentFor(tab.value),
                      x: rect.left,
                      y: rect.bottom,
                    });
                  })()
                }
                onMouseLeave={() => onTooltipChange(null)}
                title={tab.description}
                className={`px-4 py-2 rounded-lg border-2 border-black text-xs font-black transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                  active
                    ? 'bg-black text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)]'
                    : 'bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 温度 */}
      <div className="flex items-center gap-3">
        <span className="flex items-center gap-1.5 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] shrink-0">
          <Thermometer size={13} strokeWidth={3} />
          温度
        </span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={settings.temperature}
          disabled={disabled}
          onChange={(e) => onChange({ temperature: Number(e.target.value) })}
          className="w-28 accent-black disabled:opacity-40"
          title="越低越稳定，越高越有创造性。优化 Prompt 建议 0.1 - 0.3"
        />
        <span className="w-10 text-center text-xs font-black text-black bg-[#FFD700] border-2 border-black rounded px-1 py-0.5 tabular-nums">
          {settings.temperature.toFixed(2)}
        </span>
      </div>

      {/* 模型 */}
      <div className="flex items-center gap-3">
        <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] shrink-0">
          模型
        </span>
        <select
          value={settings.model}
          disabled={disabled}
          onChange={(e) => onChange({ model: e.target.value })}
          className="px-3 py-2 rounded-lg border-2 border-black bg-white text-xs font-black text-slate-800 outline-none cursor-pointer disabled:opacity-40"
          title={
            MODEL_OPTIONS.find((option) => option.value === settings.model)?.hint
          }
        >
          {MODEL_OPTIONS.map((option) => (
            <option key={option.value || 'default'} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
