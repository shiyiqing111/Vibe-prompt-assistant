export async function generateVibePrompt(userInput: string): Promise<string> {
  let response: Response;
  try {
    response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userInput }),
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
    throw new Error('服务器返回了无效响应。');
  }

  if (!response.ok) {
    throw new Error(data.error || `请求失败 (HTTP ${response.status})`);
  }

  if (!data.text) {
    throw new Error('AI 返回了空响应。');
  }

  return data.text;
}
