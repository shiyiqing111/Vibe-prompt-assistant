import OpenAI from 'openai';

const apiKey = import.meta.env.VITE_OPENAI_API_KEY;
const baseURL = import.meta.env.VITE_OPENAI_BASE_URL ? 
  (import.meta.env.VITE_OPENAI_BASE_URL.endsWith('/v1') ? import.meta.env.VITE_OPENAI_BASE_URL : `${import.meta.env.VITE_OPENAI_BASE_URL}/v1`)
  : 'https://api.openai.com/v1';

// Initialize the client only if the key is present
const openai = apiKey ? new OpenAI({ 
  apiKey,
  baseURL,
  dangerouslyAllowBrowser: true // Allowing browser usage for this demo app
}) : null;

export async function generateVibePrompt(userInput: string): Promise<string> {
  // Check if API key is configured
  if (!apiKey || apiKey === 'MY_OPENAI_API_KEY') {
    throw new Error('请在 .env 文件中配置有效的 VITE_OPENAI_API_KEY 以启用 AI 功能。');
  }

  if (!openai) {
    throw new Error('AI 客户端初始化失败。');
  }

  const systemPrompt = `You are an expert Prompt Engineer specializing in "Vibe Coding".
Your task is to take a raw user idea and transform it into a structured, high-quality coding prompt following the "Vibe Coding" format.

The output MUST be in Markdown format and strictly follow this structure:

# Vibe Coding 任务指令

## 1. 背景上下文 (Context)
[Describe the context of the project or task based on the user's input. Infer reasonable details if missing.]

## 2. 核心目标 (Goals)
- [Goal 1]
- [Goal 2]
- [Goal 3]

## 3. 任务拆分 (Task Breakdown)
- **任务 A**: [Task Name] - [Brief description]
- **任务 B**: [Task Name] - [Brief description]
- **任务 C**: [Task Name] - [Brief description]
- **任务 D**: [Task Name] - [Brief description]

---
*原始输入参考：${userInput.substring(0, 50).replace(/\n/g, ' ')}...*

Rules:
1.  Detect the language of the user's input. If the input is in Chinese, the output MUST be in Chinese. If the input is in English, translate the headers and content to English.
2.  Be professional, concise, and clear.
3.  Ensure the tasks are actionable and follow modern software engineering best practices.
4.  Do NOT output anything else besides the structured prompt.`;

  try {
    const response = await openai.chat.completions.create({
      model: 'gemini-3-pro-preview', // User preferred model
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Refine this idea into a Vibe Coding prompt: "${userInput}"` }
      ],
    });

    const text = response.choices[0]?.message?.content;
    if (!text) {
      throw new Error('AI 返回了空响应。');
    }
    return text;
  } catch (error: any) {
    console.error('OpenAI API Error:', error);
    if (error.message && (error.message.includes('fetch') || error.message.includes('network'))) {
      throw new Error('网络连接失败。如果您在中国大陆，请在 .env 中配置可用的 VITE_OPENAI_BASE_URL（如中转代理地址）。');
    }
    throw new Error(error.message || 'AI 服务暂时不可用，请稍后再试。');
  }
}
