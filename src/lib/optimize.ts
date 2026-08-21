import type { PromptType } from '../../lib/prompt-templates';

export type OptimizeParams = {
  userInput: string;
  promptType: PromptType;
  customPrompt?: string;
  temperature: number;
  model?: string;
};

export async function optimizePrompt({
  userInput,
  promptType,
  customPrompt,
  temperature,
  model,
}: OptimizeParams): Promise<string> {
  let response: Response;
  try {
    response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userInput,
        promptType,
        customPrompt,
        temperature,
        model,
      }),
    });
  } catch {
    throw new Error(
      '网络连接失败。请确认已部署最新版本，且 Vercel 环境变量已配置 OPENAI_API_KEY。',
    );
  }

  let data: { text?: string; error?: string };
  try {
    data = await response.json();
  } catch {
    throw new Error(
      `服务器返回了无效响应 (HTTP ${response.status})。请确认已 Redeploy，并检查 Vercel 函数日志。`,
    );
  }

  if (!response.ok) {
    throw new Error(data.error || `请求失败 (HTTP ${response.status})`);
  }

  if (!data.text) {
    throw new Error('AI 返回了空响应。');
  }

  return data.text;
}
