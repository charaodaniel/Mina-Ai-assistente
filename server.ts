import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ProviderRequestError } from './server/providers/GeminiProvider.ts';
import { ProviderManager } from './server/providers/ProviderManager.ts';
import type {
  AIProviderId,
  AssistantMode,
  ChatRequestPayload,
  ChatStreamChunk,
  ExpressionId,
} from './src/types/mina.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const providerManager = new ProviderManager();

const VALID_PROVIDER_IDS = new Set<AIProviderId>([
  'gemini',
  'nvidia',
  'groq',
  'openrouter',
  'free-llm',
]);

function isValidMode(mode: unknown): mode is AssistantMode {
  return mode === 'daily' || mode === 'roleplay';
}

function sendSseEvent(res: Response, payload: ChatStreamChunk): void {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

async function createServer() {
  const app = express();
  const httpServer = http.createServer(app);

  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json(providerManager.getHealthStatus());
  });

  app.post('/api/health/reset', (_req: Request, res: Response) => {
    providerManager.resetCooldowns();
    res.json(providerManager.getHealthStatus());
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Partial<ChatRequestPayload>;
    const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';

    if (!rawMessage) {
      res.status(400).json({
        error: 'Digite uma mensagem antes de enviar para a Mina.',
        code: 'EMPTY_MESSAGE',
      });
      return;
    }

    if (rawMessage.length > 8000) {
      res.status(400).json({
        error: 'A mensagem excede o limite máximo de 8.000 caracteres.',
        code: 'MESSAGE_TOO_LONG',
      });
      return;
    }

    const mode: AssistantMode = isValidMode(body.mode) ? body.mode : 'daily';
    const history = Array.isArray(body.history)
      ? body.history
          .filter(
            (item): item is { role: 'user' | 'assistant'; content: string } =>
              Boolean(item) &&
              (item.role === 'user' || item.role === 'assistant') &&
              typeof item.content === 'string'
          )
          .slice(-24)
      : [];

    const wantsStream = body.stream !== false;
    const providerId: AIProviderId =
      typeof body.providerId === 'string' &&
      VALID_PROVIDER_IDS.has(body.providerId as AIProviderId)
        ? (body.providerId as AIProviderId)
        : 'gemini';
    const autoFallback = body.autoFallback !== false;
    const modelId =
      typeof body.modelId === 'string' ? body.modelId : undefined;
    const personality =
      body.personality && typeof body.personality === 'object'
        ? body.personality
        : undefined;
    const memoryFacts = Array.isArray(body.memoryFacts)
      ? body.memoryFacts
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, 20)
      : undefined;

    const screenContext =
      body.screenContext && typeof body.screenContext === 'object'
        ? body.screenContext
        : undefined;

    const visualSnapshot =
      body.visualSnapshot &&
      typeof body.visualSnapshot === 'object' &&
      typeof body.visualSnapshot.data === 'string' &&
      body.visualSnapshot.data.length > 0 &&
      body.visualSnapshot.data.length <= 450_000 &&
      (body.visualSnapshot.mimeType === 'image/jpeg' ||
        body.visualSnapshot.mimeType === 'image/png')
        ? body.visualSnapshot
        : undefined;

    const usageSummary =
      typeof body.usageSummary === 'string' && body.usageSummary.trim()
        ? body.usageSummary.trim().slice(0, 650)
        : undefined;

    const conversationRecallContext =
      typeof body.conversationRecallContext === 'string' &&
      body.conversationRecallContext.trim()
        ? body.conversationRecallContext.trim().slice(0, 6000)
        : undefined;

    const capabilitiesContext =
      typeof body.capabilitiesContext === 'string' &&
      body.capabilitiesContext.trim()
        ? body.capabilitiesContext.trim().slice(0, 7500)
        : undefined;

    const webSearchEnabled = body.webSearchEnabled !== false;
    const localDateTime =
      typeof body.localDateTime === 'string' && body.localDateTime.trim()
        ? body.localDateTime.trim().slice(0, 120)
        : undefined;

    if (!wantsStream) {
      try {
        const execution = await providerManager.generateWithFailover(
          providerId,
          autoFallback,
          {
            message: rawMessage,
            history,
            mode,
            modelId,
            webSearchEnabled,
            localDateTime,
            personality,
            memoryFacts,
            conversationRecallContext,
            capabilitiesContext,
            screenContext,
            visualSnapshot,
            usageSummary,
          }
        );
        res.json({
          text: execution.result.text,
          model: execution.result.model,
          expression: execution.result.expression,
          appearancePatch: execution.result.appearancePatch,
          alertCommand: execution.result.alertCommand,
          settingsCommand: execution.result.settingsCommand,
          deviceCommand: execution.result.deviceCommand,
          groundingSources: execution.result.groundingSources,
          searchQueries: execution.result.searchQueries,
          provider: execution.usedProvider,
          providerLabel: execution.usedProviderLabel,
          fallbackFrom: execution.fallbackFrom,
          fallbackNotice: execution.fallbackNotice,
          usage: execution.result.usage,
        });
      } catch (err) {
        const providerErr =
          err instanceof ProviderRequestError
            ? err
            : new ProviderRequestError('Erro interno ao processar a mensagem.');
        res.status(providerErr.statusCode).json({
          error: providerErr.message,
          code: providerErr.code,
        });
      }
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const upstreamAbort = new AbortController();
    let closed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        closed = true;
        upstreamAbort.abort();
      }
    });

    try {
      const execution = await providerManager.streamWithFailover(
        providerId,
        autoFallback,
        {
          message: rawMessage,
          history,
          mode,
          modelId,
          webSearchEnabled,
          localDateTime,
          personality,
          memoryFacts,
          conversationRecallContext,
          capabilitiesContext,
          screenContext,
          visualSnapshot,
          usageSummary,
          signal: upstreamAbort.signal,
        },
        {
          onProviderSelected: (info) => {
            if (!closed) {
              sendSseEvent(res, {
                type: 'provider',
                provider: info.provider,
                providerLabel: info.providerLabel,
                fallbackFrom: info.fallbackFrom,
                fallbackNotice: info.fallbackNotice,
              });
            }
          },
          onDelta: (chunkText) => {
            if (!closed) {
              sendSseEvent(res, { type: 'delta', text: chunkText });
            }
          },
          onSentiment: (expression) => {
            if (!closed) {
              sendSseEvent(res, { type: 'sentiment', expression });
            }
          },
          onAppearance: (appearancePatch) => {
            if (!closed) {
              sendSseEvent(res, { type: 'appearance', appearancePatch });
            }
          },
          onAlert: (alertCommand) => {
            if (!closed) {
              sendSseEvent(res, { type: 'alert', alertCommand });
            }
          },
          onSettings: (settingsCommand) => {
            if (!closed) {
              sendSseEvent(res, { type: 'settings', settingsCommand });
            }
          },
          onGrounding: (info) => {
            if (!closed) {
              sendSseEvent(res, {
                type: 'grounding',
                groundingSources: info.groundingSources,
                searchQueries: info.searchQueries,
              });
            }
          },
          onDevice: (deviceCommand) => {
            if (!closed) {
              sendSseEvent(res, { type: 'device', deviceCommand });
            }
          },
        }
      );

      if (!closed) {
        sendSseEvent(res, {
          type: 'done',
          model: execution.result.model,
          expression: execution.result.expression,
          appearancePatch: execution.result.appearancePatch,
          alertCommand: execution.result.alertCommand,
          settingsCommand: execution.result.settingsCommand,
          deviceCommand: execution.result.deviceCommand,
          groundingSources: execution.result.groundingSources,
          searchQueries: execution.result.searchQueries,
          provider: execution.usedProvider,
          providerLabel: execution.usedProviderLabel,
          fallbackFrom: execution.fallbackFrom,
          fallbackNotice: execution.fallbackNotice,
          usage: execution.result.usage,
        });
        res.end();
      }
    } catch (err) {
      const providerErr =
        err instanceof ProviderRequestError
          ? err
          : new ProviderRequestError('Erro interno durante o streaming.');

      if (!closed) {
        sendSseEvent(res, {
          type: 'error',
          error: providerErr.message,
          code: providerErr.code,
        });
        res.end();
      }
    }
  });

  app.post('/api/transcribe', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      audioBase64?: unknown;
      mimeType?: unknown;
      providerId?: unknown;
      autoFallback?: unknown;
    };

    const audioBase64 =
      typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const mimeType =
      typeof body.mimeType === 'string' && body.mimeType.trim()
        ? body.mimeType.trim().split(';')[0]
        : 'audio/webm';
    const providerId: AIProviderId | undefined =
      typeof body.providerId === 'string' &&
      VALID_PROVIDER_IDS.has(body.providerId as AIProviderId)
        ? (body.providerId as AIProviderId)
        : undefined;
    const autoFallback = body.autoFallback !== false;

    if (!audioBase64) {
      res.status(400).json({
        error: 'Nenhum áudio foi capturado para transcrição.',
        code: 'EMPTY_AUDIO',
      });
      return;
    }

    const allowedAudioPrefix = mimeType.startsWith('audio/');
    if (!allowedAudioPrefix) {
      res.status(400).json({
        error: 'Formato de áudio inválido.',
        code: 'INVALID_AUDIO_MIME',
      });
      return;
    }

    try {
      const execution = await providerManager.transcribeWithFailover(
        providerId,
        autoFallback,
        {
          audioBase64,
          mimeType,
        }
      );
      res.json({
        text: execution.result.text,
        model: execution.result.model,
        provider: execution.usedProvider,
        providerLabel: execution.usedProviderLabel,
        usage: execution.result.usage,
      });
    } catch (err) {
      const providerErr =
        err instanceof ProviderRequestError
          ? err
          : new ProviderRequestError('Falha ao transcrever sua fala.');
      res.status(providerErr.statusCode).json({
        error: providerErr.message,
        code: providerErr.code,
      });
    }
  });

  app.post('/api/speak', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      text?: unknown;
      expression?: unknown;
      voiceName?: unknown;
      providerId?: unknown;
      autoFallback?: unknown;
    };

    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) {
      res.status(400).json({
        error: 'Informe o texto para a Mina falar.',
        code: 'EMPTY_TTS_TEXT',
      });
      return;
    }

    const expression =
      typeof body.expression === 'string'
        ? (body.expression as ExpressionId)
        : undefined;
    const voiceName =
      typeof body.voiceName === 'string' ? body.voiceName : undefined;
    const providerId: AIProviderId | undefined =
      typeof body.providerId === 'string' &&
      VALID_PROVIDER_IDS.has(body.providerId as AIProviderId)
        ? (body.providerId as AIProviderId)
        : undefined;
    const autoFallback = body.autoFallback !== false;

    try {
      const execution = await providerManager.synthesizeSpeechWithFailover(
        providerId,
        autoFallback,
        {
          text,
          expression,
          voiceName,
        }
      );
      res.json({
        audioBase64: execution.result.audioBase64,
        mimeType: execution.result.mimeType,
        model: execution.result.model,
        provider: execution.usedProvider,
        providerLabel: execution.usedProviderLabel,
        fallbackFrom: execution.fallbackFrom,
        fallbackNotice: execution.fallbackNotice,
        usage: execution.result.usage,
      });
    } catch (err) {
      const providerErr =
        err instanceof ProviderRequestError
          ? err
          : new ProviderRequestError('Falha ao sintetizar a voz da Mina.');
      res.status(providerErr.statusCode).json({
        error: providerErr.message,
        code: providerErr.code,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        ws: { server: httpServer },
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Mina server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start Mina server:', err);
  process.exit(1);
});
