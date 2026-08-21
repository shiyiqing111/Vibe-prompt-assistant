import {
  buildMessages,
  DEFAULT_MAX_OUTPUT_TOKENS,
  DEFAULT_PROMPT_TYPE,
  DEFAULT_TEMPERATURE,
  type PromptType,
} from './prompt-templates.js';

export type UpstreamConfig = {
  apiKey: string;
  baseURL: string;
  model: string;
};

export type OptimizeOptions = {
  promptType?: PromptType;
  customPrompt?: string;
  temperature?: number;
  /** 覆盖默认模型；为空则使用 config.model */
  model?: string;
  maxOutputTokens?: number;
};

type EnvMap = Record<string, string | undefined>;

export function getUpstreamConfig(env: EnvMap = process.env): UpstreamConfig {
  const apiKey =
    env.OPENAI_API_KEY ||
    env.ANTHROPIC_AUTH_TOKEN ||
    env.ANTHROPIC_API_KEY ||
    env.VITE_OPENAI_API_KEY ||
    '';
  const rawBase =
    env.OPENAI_BASE_URL ||
    env.ANTHROPIC_BASE_URL ||
    env.VITE_OPENAI_BASE_URL ||
    'https://api.openai.com';
  const baseURL = rawBase.replace(/\/$/, '');
  const model =
    env.OPENAI_MODEL ||
    env.ANTHROPIC_MODEL ||
    env.VITE_OPENAI_MODEL ||
    'MiniMax-M2.7-highspeed';

  return { apiKey, baseURL, model };
}

function openAiBaseURL(baseURL: string): string {
  return baseURL.endsWith('/v1') ? baseURL : `${baseURL}/v1`;
}

function clampTemperature(value: unknown): number {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return DEFAULT_TEMPERATURE;
  }
  return Math.min(1, Math.max(0, value));
}

/** 把上游返回的错误翻译成用户能看懂的话 */
function describeUpstreamError(
  status: number,
  upstreamMessage: string | undefined,
): string {
  const detail = upstreamMessage ? `：${upstreamMessage}` : '';
  switch (status) {
    case 401:
    case 403:
      return `API Key 无效或无权访问该模型${detail}`;
    case 404:
      return `模型不存在或接口地址有误${detail}`;
    case 413:
      return `输入内容过长，请缩短后重试${detail}`;
    case 429:
      return `请求过于频繁或已超出配额，请稍后再试${detail}`;
    default:
      if (status >= 500) {
        return `上游服务暂时不可用 (HTTP ${status})${detail}`;
      }
      return upstreamMessage || `上游 API 错误 (HTTP ${status})`;
  }
}

async function callPrimaryChat(
  userInput: string,
  config?: UpstreamConfig,
  options: OptimizeOptions = {},
): Promise<string> {
  const { apiKey, baseURL, model: configuredModel } =
    config ?? getUpstreamConfig();

  if (!apiKey || apiKey === 'MY_OPENAI_API_KEY') {
    throw new Error(
      '未配置 API Key。请在 Vercel 环境变量中设置 OPENAI_API_KEY（或本地 .env）。',
    );
  }

  const model = options.model?.trim() || configuredModel;
  const messages = buildMessages(
    userInput,
    options.promptType ?? DEFAULT_PROMPT_TYPE,
    options.customPrompt,
  );

  let response: Response;
  try {
    // 先走 OpenAI 兼容接口；多数中转站（含 Gotoken）同时支持这套协议
    response = await fetch(`${openAiBaseURL(baseURL)}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: clampTemperature(options.temperature),
        max_tokens: options.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
      }),
    });
  } catch (networkError) {
    // fetch 的顶层 message 恒为 "fetch failed"，真正的原因在 cause 里
    const cause = (networkError as { cause?: { code?: string; message?: string } })
      ?.cause;
    const reason =
      cause?.code ||
      cause?.message ||
      (networkError instanceof Error ? networkError.message : '未知原因');
    throw new Error(`无法连接上游 API (${baseURL})：${reason}`);
  }

  const rawBody = await response.text();

  let data: {
    error?: { message?: string };
    message?: string;
    choices?: Array<{
      message?: { content?: string };
      finish_reason?: string;
    }>;
  };
  try {
    data = JSON.parse(rawBody);
  } catch {
    if (!response.ok) {
      throw new Error(
        describeUpstreamError(response.status, rawBody.slice(0, 200)),
      );
    }
    throw new Error(`无法解析上游响应 (HTTP ${response.status})`);
  }

  if (!response.ok) {
    throw new Error(
      describeUpstreamError(
        response.status,
        data.error?.message || data.message,
      ),
    );
  }

  const choice = data.choices?.[0];
  const text = choice?.message?.content?.trim();

  if (!text) {
    if (choice?.finish_reason === 'content_filter') {
      throw new Error('内容被上游安全策略拦截，请调整输入后重试。');
    }
    if (choice?.finish_reason === 'length') {
      throw new Error('输出被长度限制截断且未返回内容，请缩短输入后重试。');
    }
    throw new Error('AI 返回了空响应。');
  }

  // 模型偶尔会把结果包进代码块，这里剥掉最外层围栏
  return stripOuterCodeFence(text);
}

function stripOuterCodeFence(text: string): string {
  const match = text.match(/^```[a-zA-Z]*\n([\s\S]*?)\n?```$/);
  return match ? match[1].trim() : text;
}

type OllamaResponse = {
  message?: { content?: string };
  error?: string;
};

/**
 * 调用 Ollama 原生 /api/chat。默认连接本机 Ollama；部署环境必须把
 * OLLAMA_BASE_URL 配成服务端可以访问的地址，浏览器的 localhost 不适用。
 */
async function callOllamaFallback(
  userInput: string,
  options: OptimizeOptions,
  env: NodeJS.ProcessEnv = process.env,
): Promise<string> {
  const baseURL = (env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(
    /\/$/,
    '',
  );
  const model = env.OLLAMA_MODEL || 'qwen2.5:7b';
  const messages = buildMessages(
    userInput,
    options.promptType ?? DEFAULT_PROMPT_TYPE,
    options.customPrompt,
  );

  let response: Response;
  try {
    response = await fetch(`${baseURL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages,
        stream: false,
        options: {
          temperature: clampTemperature(options.temperature),
          num_predict:
            options.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
        },
      }),
      signal: AbortSignal.timeout(4000),
    });
  } catch (error) {
    const cause = (error as { cause?: { code?: string; message?: string } })
      ?.cause;
    throw new Error(
      `无法连接 Ollama (${baseURL})：${
        cause?.code ||
        cause?.message ||
        (error instanceof Error ? error.message : '未知原因')
      }`,
    );
  }

  const rawBody = await response.text();
  let data: OllamaResponse;
  try {
    data = JSON.parse(rawBody);
  } catch {
    throw new Error(`Ollama 返回了无效响应 (HTTP ${response.status})`);
  }

  if (!response.ok) {
    throw new Error(data.error || `Ollama 请求失败 (HTTP ${response.status})`);
  }

  const text = data.message?.content?.trim();
  if (!text) throw new Error('Ollama 返回了空响应');
  return stripOuterCodeFence(text);
}

function isLocalOllamaUrl(baseURL: string): boolean {
  try {
    const host = new URL(baseURL).hostname;
    return host === '127.0.0.1' || host === 'localhost';
  } catch {
    return true;
  }
}

/**
 * 优先调用配置的 OpenAI 兼容服务；失败后再尝试 Ollama。
 * Vercel 上如果 Ollama 仍指向本机地址，则跳过兜底，避免请求一直挂起直到超时。
 */
export async function callUpstreamChat(
  userInput: string,
  config?: UpstreamConfig,
  options: OptimizeOptions = {},
): Promise<string> {
  try {
    return await callPrimaryChat(userInput, config, options);
  } catch (primaryError) {
    const ollamaBase = (
      process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434'
    ).replace(/\/$/, '');
    const skipOllama =
      Boolean(process.env.VERCEL) && isLocalOllamaUrl(ollamaBase);

    if (skipOllama) {
      throw primaryError;
    }

    try {
      return await callOllamaFallback(userInput, options);
    } catch (ollamaError) {
      const primaryMessage =
        primaryError instanceof Error ? primaryError.message : '未知错误';
      const ollamaMessage =
        ollamaError instanceof Error ? ollamaError.message : '未知错误';
      throw new Error(
        `云端模型失败：${primaryMessage}；Ollama 兜底也失败：${ollamaMessage}`,
      );
    }
  }
}
