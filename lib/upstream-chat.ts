import { buildVibeCodingMessages } from './vibe-coding-prompt';

export type UpstreamConfig = {
  apiKey: string;
  baseURL: string;
  model: string;
};

export function getUpstreamConfig(env: NodeJS.ProcessEnv = process.env): UpstreamConfig {
  const apiKey =
    env.OPENAI_API_KEY || env.VITE_OPENAI_API_KEY || '';
  const rawBase =
    env.OPENAI_BASE_URL ||
    env.VITE_OPENAI_BASE_URL ||
    'https://api.openai.com';
  const baseURL = rawBase.endsWith('/v1')
    ? rawBase
    : `${rawBase.replace(/\/$/, '')}/v1`;
  const model =
    env.OPENAI_MODEL || env.VITE_OPENAI_MODEL || 'gemini-3-pro-preview';

  return { apiKey, baseURL, model };
}

export async function callUpstreamChat(
  userInput: string,
  config?: UpstreamConfig,
): Promise<string> {
  const { apiKey, baseURL, model } = config ?? getUpstreamConfig();

  if (!apiKey || apiKey === 'MY_OPENAI_API_KEY') {
    throw new Error(
      '未配置 API Key。请在 Vercel 环境变量中设置 OPENAI_API_KEY（或本地 .env）。',
    );
  }

  const messages = buildVibeCodingMessages(userInput);
  const response = await fetch(`${baseURL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model, messages }),
  });

  let data: {
    error?: { message?: string };
    message?: string;
    choices?: Array<{ message?: { content?: string } }>;
  };
  try {
    data = await response.json();
  } catch {
    throw new Error(`无法解析上游响应 (HTTP ${response.status})`);
  }

  if (!response.ok) {
    const msg =
      data.error?.message ||
      data.message ||
      `上游 API 错误 (HTTP ${response.status})`;
    throw new Error(msg);
  }

  const text = data.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error('AI 返回了空响应。');
  }
  return text;
}
