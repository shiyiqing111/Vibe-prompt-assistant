import { BadRequestError, parseOptimizeRequest } from '../lib/parse-request.js';
import { callUpstreamChat } from '../lib/upstream-chat.js';

export const config = {
  maxDuration: 60,
};

export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { userInput, ...options } = parseOptimizeRequest(req.body);
    const text = await callUpstreamChat(userInput, undefined, options);
    return res.status(200).json({ text });
  } catch (error: unknown) {
    if (error instanceof BadRequestError) {
      return res.status(400).json({ error: error.message });
    }
    const message = error instanceof Error ? error.message : '服务器处理失败';
    console.error('API /api/chat error:', error);
    return res.status(500).json({ error: message });
  }
}
