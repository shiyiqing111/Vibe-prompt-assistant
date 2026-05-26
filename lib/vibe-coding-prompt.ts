export function buildVibeCodingMessages(userInput: string) {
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

  return [
    { role: 'system' as const, content: systemPrompt },
    {
      role: 'user' as const,
      content: `Refine this idea into a Vibe Coding prompt: "${userInput}"`,
    },
  ];
}
