import { DEFAULT_MODEL, isAllowedModel } from './models.js';
import {
  DEFAULT_PROMPT_TYPE,
  DEFAULT_TEMPERATURE,
  isPromptType,
  MAX_USER_INPUT_LENGTH,
  type PromptType,
} from './prompt-templates.js';

export type OptimizeRequest = {
  userInput: string;
  promptType: PromptType;
  customPrompt?: string;
  temperature: number;
  model?: string;
};

export class BadRequestError extends Error {}

/**
 * 校验并归一化 /api/chat 的请求体。非法字段一律回退到安全默认值，
 * 只有 userInput 缺失或超长才报错。
 */
export function parseOptimizeRequest(raw: unknown): OptimizeRequest {
  const body = (typeof raw === 'string' ? safeJsonParse(raw) : raw) as
    | Record<string, unknown>
    | null;

  if (!body || typeof body !== 'object') {
    throw new BadRequestError('请求体格式错误');
  }

  const userInput = body.userInput;
  if (typeof userInput !== 'string' || !userInput.trim()) {
    throw new BadRequestError('缺少 userInput');
  }
  if (userInput.length > MAX_USER_INPUT_LENGTH) {
    throw new BadRequestError(
      `输入过长（${userInput.length} 字），请精简到 ${MAX_USER_INPUT_LENGTH} 字以内`,
    );
  }

  const promptType = isPromptType(body.promptType)
    ? body.promptType
    : DEFAULT_PROMPT_TYPE;

  const rawCustom = body.customPrompt;
  const customPrompt =
    promptType === 'custom' && typeof rawCustom === 'string'
      ? rawCustom.slice(0, MAX_USER_INPUT_LENGTH)
      : undefined;

  if (promptType === 'custom' && !customPrompt?.trim()) {
    throw new BadRequestError('自定义模板内容为空，请先填写模板');
  }

  const rawTemperature = body.temperature;
  const temperature =
    typeof rawTemperature === 'number' && !Number.isNaN(rawTemperature)
      ? Math.min(1, Math.max(0, rawTemperature))
      : DEFAULT_TEMPERATURE;

  const model =
    isAllowedModel(body.model) && body.model ? body.model : DEFAULT_MODEL;

  return {
    userInput: userInput.trim(),
    promptType,
    customPrompt,
    temperature,
    model,
  };
}

function safeJsonParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
