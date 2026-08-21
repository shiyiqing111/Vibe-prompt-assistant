import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import {BadRequestError, parseOptimizeRequest} from './lib/parse-request';
import {callUpstreamChat} from './lib/upstream-chat';

function apiChatDevPlugin(mode: string) {
  const env = loadEnv(mode, '.', '');
  return {
    name: 'api-chat-dev',
    configureServer(server: {middlewares: {use: Function}}) {
      server.middlewares.use(
        async (
          req: {method?: string; url?: string; on: Function},
          res: {
            statusCode: number;
            setHeader: Function;
            end: Function;
          },
          next: () => void,
        ) => {
          if (req.url !== '/api/chat') return next();
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({error: 'Method not allowed'}));
            return;
          }

          const chunks: Buffer[] = [];
          req.on('data', (chunk: Buffer) => chunks.push(chunk));
          req.on('end', async () => {
            try {
              const {userInput, ...options} = parseOptimizeRequest(
                Buffer.concat(chunks).toString(),
              );
              const text = await callUpstreamChat(
                userInput,
                {
                  apiKey:
                    env.OPENAI_API_KEY || env.VITE_OPENAI_API_KEY || '',
                  baseURL: (() => {
                    const raw =
                      env.OPENAI_BASE_URL ||
                      env.VITE_OPENAI_BASE_URL ||
                      'https://api.openai.com';
                    return raw.endsWith('/v1')
                      ? raw
                      : `${raw.replace(/\/$/, '')}/v1`;
                  })(),
                  model:
                    env.OPENAI_MODEL ||
                    env.VITE_OPENAI_MODEL ||
                    'gemini-3-pro-preview',
                },
                options,
              );
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({text}));
            } catch (error: unknown) {
              const isBadRequest = error instanceof BadRequestError;
              const message =
                error instanceof Error ? error.message : '服务器错误';
              res.statusCode = isBadRequest ? 400 : 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({error: message}));
            }
          });
        },
      );
    },
  };
}

export default defineConfig(({mode}) => {
  return {
    plugins: [react(), tailwindcss(), apiChatDevPlugin(mode)],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // File watching is disabled there to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
