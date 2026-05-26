import { callUpstreamChat } from '../lib/upstream-chat';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body =
      typeof req.body === 'string'
        ? JSON.parse(req.body)
        : req.body ?? {};
    const userInput = body.userInput;

    if (!userInput || typeof userInput !== 'string') {
      return res.status(400).json({ error: '缺少 userInput' });
    }

    const text = await callUpstreamChat(userInput.trim());
    return res.status(200).json({ text });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : '服务器处理失败';
    console.error('API /api/chat error:', error);
    return res.status(500).json({ error: message });
  }
}
