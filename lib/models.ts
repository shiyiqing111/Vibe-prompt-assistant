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
export const MODEL_OPTIONS: ModelOption[] = [
  { value: '', label: '服务端默认', hint: '使用环境变量 OPENAI_MODEL 配置的模型' },
  { value: 'gemini-3-pro-preview', label: 'Gemini 3 Pro', hint: '质量最高，速度较慢' },
  { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', hint: '质量与速度均衡' },
  { value: 'gemini-2.0-flash-lite', label: 'Gemini 2.0 Flash Lite', hint: '速度最快，成本最低' },
];

export function isAllowedModel(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    MODEL_OPTIONS.some((option) => option.value === value)
  );
}
