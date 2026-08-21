export type ModelOption = {
  /** 传给上游 API 的模型名。空字符串表示沿用服务端 OPENAI_MODEL 配置 */
  value: string;
  label: string;
  hint: string;
};

/**
 * 可选模型白名单。前端只能从这里挑，服务端也按此校验，
 * 避免任意模型名被透传到上游计费接口。
 */
export const DEFAULT_MODEL = 'MiniMax-M2.7-highspeed';

export const MODEL_OPTIONS: ModelOption[] = [
  { value: DEFAULT_MODEL, label: 'MiniMax M2.7 Fast', hint: 'Gotoken 当前可用的快速模型' },
  { value: 'MiniMax-M2.7', label: 'MiniMax M2.7', hint: '质量更好，速度稍慢' },
];

export function isAllowedModel(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    MODEL_OPTIONS.some((option) => option.value === value)
  );
}
