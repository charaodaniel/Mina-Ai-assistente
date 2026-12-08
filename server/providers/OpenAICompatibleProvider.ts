import type {
  AIProviderId,
  AppearancePatch,
  ExpressionId,
} from '../../src/types/mina.ts';
import { resolveModelForProvider } from '../config/models.ts';
import { getSystemInstructionForMode } from '../prompts/minaPersona.ts';
import type {
  AIProvider,
  ProviderGenerateInput,
  ProviderGenerateResult,
} from './AIProvider.ts';
import { ProviderRequestError } from './GeminiProvider.ts';
import { extractAndStripTags, StreamingTagFilter } from './tagParser.ts';

export interface OpenAICompatibleConfig {
  id: AIProviderId;
  displayName: string;
  description: string;
  envHint?: string;
  getBaseUrl: () => string;
  getApiKey: () => string | undefined;
  requiresKey: boolean;
  isEnabled?: () => boolean;
  extraHeaders?: () => Record<string, string>;
}

interface ChatCompletionPayload {
  choices?: Array<{
    message?: { content?: string | null };
    delta?: { content?: string | null };
  }>;
  error?: { message?: string; code?: string };
}

function buildCompletionEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (
    trimmed.endsWith('/chat/completions') ||
    trimmed.endsWith('/openai')
  ) {
    return trimmed;
  }
  return `${trimmed}/chat/completions`;
}

function createMergedSignal(
  userSignal: AbortSignal | undefined,
  timeoutMs: number
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error('TIMEOUT'));
  }, timeoutMs);

  const onUserAbort = () => {
    controller.abort(userSignal?.reason ?? new Error('ABORTED'));
  };

  if (userSignal) {
    if (userSignal.aborted) {
      onUserAbort();
    } else {
      userSignal.addEventListener('abort', onUserAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      userSignal?.removeEventListener('abort', onUserAbort);
    },
  };
}

function classifyHttpFailure(
  providerName: string,
  status: number,
  detail: string
): ProviderRequestError {
  if (status === 401 || status === 403) {
    return new ProviderRequestError(
      `Chave de API inválida ou sem permissão em ${providerName}.`,
      status,
      'API_KEY_INVALID'
    );
  }
  if (status === 404) {
    return new ProviderRequestError(
      `Modelo não encontrado em ${providerName}: ${detail || 'verifique o identificador'}.`,
      404,
      'MODEL_NOT_FOUND'
    );
  }
  if (status === 429) {
    return new ProviderRequestError(
      `Limite de requisições atingido em ${providerName}.`,
      429,
      'RESOURCE_EXHAUSTED'
    );
  }
  if (status >= 500) {
    return new ProviderRequestError(
      `${providerName} está temporariamente indisponível (${status}).`,
      503,
      'UPSTREAM_UNAVAILABLE'
    );
  }
  return new ProviderRequestError(
    `Erro ao consultar ${providerName} (${status}): ${detail || 'falha inesperada'}.`,
    status,
    'PROVIDER_ERROR'
  );
}

/**
 * Extrai objetos JSON completos de fluxos SSE mesmo quando múltiplos frames
 * "data: {...}data: {...}" chegam concatenados sem quebra de linha dupla.
 */
function consumeSseJsonObjects(buffer: string): {
  objects: ChatCompletionPayload[];
  done: boolean;
  remainder: string;
} {
  const objects: ChatCompletionPayload[] = [];
  let done = false;
  let i = 0;

  while (i < buffer.length) {
    const dataIdx = buffer.indexOf('data:', i);
    if (dataIdx === -1) {
      return { objects, done, remainder: '' };
    }

    let cursor = dataIdx + 5;
    while (cursor < buffer.length && (buffer[cursor] === ' ' || buffer[cursor] === '\t')) {
      cursor += 1;
    }

    if (buffer.startsWith('[DONE]', cursor)) {
      done = true;
      return { objects, done, remainder: '' };
    }

    if (cursor >= buffer.length) {
      return { objects, done, remainder: buffer.slice(dataIdx) };
    }

    if (buffer[cursor] !== '{') {
      const nl = buffer.indexOf('\n', cursor);
      if (nl === -1) {
        return { objects, done, remainder: buffer.slice(dataIdx) };
      }
      i = nl + 1;
      continue;
    }

    let depth = 0;
    let inString = false;
    let escaped = false;
    let endIdx = -1;

    for (let j = cursor; j < buffer.length; j += 1) {
      const ch = buffer[j];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === '{') {
        depth += 1;
      } else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          endIdx = j;
          break;
        }
      }
    }

    if (endIdx === -1) {
      // JSON incompleto: aguarda próximo chunk
      return { objects, done, remainder: buffer.slice(dataIdx) };
    }

    const jsonText = buffer.slice(cursor, endIdx + 1);
    try {
      objects.push(JSON.parse(jsonText) as ChatCompletionPayload);
    } catch {
      // Ignora frame malformado individual
    }
    i = endIdx + 1;
  }

  return { objects, done, remainder: '' };
}

export class OpenAICompatibleProvider implements AIProvider {
  readonly id: AIProviderId;
  readonly displayName: string;
  readonly description: string;
  readonly envHint?: string;
  private readonly cfg: OpenAICompatibleConfig;

  constructor(cfg: OpenAICompatibleConfig) {
    this.cfg = cfg;
    this.id = cfg.id;
    this.displayName = cfg.displayName;
    this.description = cfg.description;
    this.envHint = cfg.envHint;
  }

  isConfigured(): boolean {
    if (this.cfg.isEnabled && !this.cfg.isEnabled()) {
      return false;
    }
    if (!this.cfg.requiresKey) {
      return Boolean(this.cfg.getBaseUrl().trim());
    }
    return Boolean(this.cfg.getApiKey()?.trim());
  }

  private buildMessages(input: ProviderGenerateInput) {
    const systemInstruction = getSystemInstructionForMode(
      input.mode,
      input.personality,
      input.memoryFacts,
      input.screenContext,
      false
    );

    const historyMessages = input.history
      .filter((turn) => turn.content.trim().length > 0)
      .slice(-20)
      .map((turn) => ({
        role: turn.role,
        content: turn.content,
      }));

    return [
      { role: 'system', content: systemInstruction },
      ...historyMessages,
      { role: 'user', content: input.message },
    ];
  }

  private buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(this.cfg.extraHeaders ? this.cfg.extraHeaders() : {}),
    };
    const apiKey = this.cfg.getApiKey()?.trim();
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    } else if (this.cfg.requiresKey) {
      throw new ProviderRequestError(
        `A chave de API de ${this.displayName} (${this.envHint || 'API_KEY'}) não está configurada no servidor.`,
        500,
        'MISSING_API_KEY'
      );
    }
    return headers;
  }

  async generateReply(
    input: ProviderGenerateInput
  ): Promise<ProviderGenerateResult> {
    if (!this.isConfigured()) {
      throw new ProviderRequestError(
        `${this.displayName} não está configurado no servidor (${this.envHint || 'verifique as variáveis de ambiente'}).`,
        503,
        'MISSING_API_KEY'
      );
    }

    const endpoint = buildCompletionEndpoint(this.cfg.getBaseUrl());
    const model = resolveModelForProvider(this.id, input.modelId);
    const headers = this.buildHeaders();
    const { signal, cleanup } = createMergedSignal(input.signal, 25_000);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          messages: this.buildMessages(input),
          stream: false,
          temperature: 0.8,
        }),
        signal,
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw classifyHttpFailure(this.displayName, response.status, errText);
      }

      const data = (await response.json()) as ChatCompletionPayload;
      const rawText = (data.choices?.[0]?.message?.content ?? '').trim();
      const parsed = extractAndStripTags(rawText);
      const cleaned = parsed.cleaned.trim();

      if (!cleaned) {
        throw new ProviderRequestError(
          `${this.displayName} retornou uma resposta vazia.`,
          502,
          'EMPTY_RESPONSE'
        );
      }

      return {
        text: cleaned,
        model,
        expression: parsed.expression,
        appearancePatch: parsed.appearancePatch,
      };
    } catch (err) {
      if (input.signal?.aborted) {
        throw new ProviderRequestError(
          'Solicitação interrompida pelo usuário.',
          499,
          'ABORTED'
        );
      }
      if (err instanceof ProviderRequestError) {
        throw err;
      }
      throw new ProviderRequestError(
        `Falha de conexão com ${this.displayName}.`,
        503,
        'UPSTREAM_UNAVAILABLE'
      );
    } finally {
      cleanup();
    }
  }

  async streamReply(
    input: ProviderGenerateInput,
    onDelta: (chunkText: string) => void,
    onSentiment?: (expression: ExpressionId) => void,
    onAppearance?: (patch: AppearancePatch) => void
  ): Promise<ProviderGenerateResult> {
    if (!this.isConfigured()) {
      throw new ProviderRequestError(
        `${this.displayName} não está configurado no servidor (${this.envHint || 'verifique as variáveis de ambiente'}).`,
        503,
        'MISSING_API_KEY'
      );
    }

    const endpoint = buildCompletionEndpoint(this.cfg.getBaseUrl());
    const model = resolveModelForProvider(this.id, input.modelId);
    const headers = this.buildHeaders();
    const { signal, cleanup } = createMergedSignal(input.signal, 30_000);

    let emittedAnyChunk = false;

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          messages: this.buildMessages(input),
          stream: true,
          temperature: 0.8,
        }),
        signal,
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw classifyHttpFailure(this.displayName, response.status, errText);
      }

      const contentType = response.headers.get('content-type') || '';
      if (!response.body || contentType.includes('application/json')) {
        const data = (await response.json()) as ChatCompletionPayload;
        const rawText = (data.choices?.[0]?.message?.content ?? '').trim();
        const parsed = extractAndStripTags(rawText);
        if (parsed.expression) onSentiment?.(parsed.expression);
        if (parsed.appearancePatch) onAppearance?.(parsed.appearancePatch);
        const cleaned = parsed.cleaned.trim();
        if (!cleaned) {
          throw new ProviderRequestError(
            `${this.displayName} retornou uma resposta vazia.`,
            502,
            'EMPTY_RESPONSE'
          );
        }
        emittedAnyChunk = true;
        onDelta(cleaned);
        return {
          text: cleaned,
          model,
          expression: parsed.expression,
          appearancePatch: parsed.appearancePatch,
        };
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let fullCleanText = '';
      let resolvedExpression: ExpressionId | undefined;
      let resolvedAppearance: AppearancePatch | undefined;
      const tagFilter = new StreamingTagFilter();

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const parsedStream = consumeSseJsonObjects(buffer);
        buffer = parsedStream.remainder;

        for (const payload of parsedStream.objects) {
          if (payload.error?.message) {
            throw new ProviderRequestError(
              `${this.displayName}: ${payload.error.message}`,
              502,
              'PROVIDER_ERROR'
            );
          }

          const piece = payload.choices?.[0]?.delta?.content ?? '';
          if (!piece) continue;

          const filtered = tagFilter.push(piece);
          if (filtered.expression) {
            resolvedExpression = filtered.expression;
            onSentiment?.(filtered.expression);
          }
          if (filtered.appearancePatch) {
            resolvedAppearance = {
              ...(resolvedAppearance ?? {}),
              ...filtered.appearancePatch,
            };
            onAppearance?.(resolvedAppearance);
          }
          if (filtered.text.length > 0) {
            emittedAnyChunk = true;
            fullCleanText += filtered.text;
            onDelta(filtered.text);
          }
        }

        if (parsedStream.done) {
          break;
        }
      }

      const tail = tagFilter.flush();
      if (tail.expression) {
        resolvedExpression = tail.expression;
        onSentiment?.(tail.expression);
      }
      if (tail.appearancePatch) {
        resolvedAppearance = {
          ...(resolvedAppearance ?? {}),
          ...tail.appearancePatch,
        };
        onAppearance?.(resolvedAppearance);
      }
      if (tail.text.length > 0) {
        emittedAnyChunk = true;
        fullCleanText += tail.text;
        onDelta(tail.text);
      }

      const trimmed = fullCleanText.trim();
      if (!trimmed) {
        throw new ProviderRequestError(
          `${this.displayName} encerrou o fluxo sem texto de resposta.`,
          502,
          'EMPTY_RESPONSE'
        );
      }

      return {
        text: trimmed,
        model,
        expression: resolvedExpression,
        appearancePatch: resolvedAppearance,
      };
    } catch (err) {
      if (input.signal?.aborted) {
        throw new ProviderRequestError(
          'Solicitação interrompida pelo usuário.',
          499,
          'ABORTED'
        );
      }
      if (err instanceof ProviderRequestError) {
        if (emittedAnyChunk) {
          (err as ProviderRequestError & { emittedAnyChunk?: boolean }).emittedAnyChunk = true;
        }
        throw err;
      }
      throw new ProviderRequestError(
        `Falha de comunicação com ${this.displayName}.`,
        503,
        'UPSTREAM_UNAVAILABLE'
      );
    } finally {
      cleanup();
    }
  }
}

export function createNvidiaProvider(): OpenAICompatibleProvider {
  return new OpenAICompatibleProvider({
    id: 'nvidia',
    displayName: 'NVIDIA NIM',
    description:
      'Modelos hospedados na infraestrutura NVIDIA NIM (Llama 3.3, Nemotron, Qwen 2.5).',
    envHint: 'NVIDIA_API_KEY',
    requiresKey: true,
    getBaseUrl: () =>
      process.env.NVIDIA_BASE_URL?.trim() ||
      'https://integrate.api.nvidia.com/v1',
    getApiKey: () => process.env.NVIDIA_API_KEY,
  });
}

export function createGroqProvider(): OpenAICompatibleProvider {
  return new OpenAICompatibleProvider({
    id: 'groq',
    displayName: 'Groq (Free Tier)',
    description:
      'Inferência ultrarrápida com cota gratuita compatível com OpenAI.',
    envHint: 'GROQ_API_KEY',
    requiresKey: true,
    getBaseUrl: () =>
      process.env.GROQ_BASE_URL?.trim() || 'https://api.groq.com/openai/v1',
    getApiKey: () => process.env.GROQ_API_KEY,
  });
}

export function createOpenRouterProvider(): OpenAICompatibleProvider {
  return new OpenAICompatibleProvider({
    id: 'openrouter',
    displayName: 'OpenRouter (Free)',
    description:
      'Acesso a modelos gratuitos (:free) e roteamento comunitário.',
    envHint: 'OPENROUTER_API_KEY',
    requiresKey: true,
    getBaseUrl: () =>
      process.env.OPENROUTER_BASE_URL?.trim() ||
      'https://openrouter.ai/api/v1',
    getApiKey: () => process.env.OPENROUTER_API_KEY,
    extraHeaders: () => ({
      'HTTP-Referer': process.env.APP_URL?.trim() || 'http://localhost:3000',
      'X-Title': 'Mina Assistente Virtual',
    }),
  });
}

export function createFreeLLMProvider(): OpenAICompatibleProvider {
  return new OpenAICompatibleProvider({
    id: 'free-llm',
    displayName: 'Free LLM API',
    description:
      'Endpoint gratuito compatível com OpenAI (pronto para uso e contingência automática).',
    envHint: 'FREE_LLM_BASE_URL (opcional)',
    requiresKey: Boolean(process.env.FREE_LLM_API_KEY?.trim()),
    isEnabled: () =>
      process.env.FREE_LLM_ENABLED?.trim().toLowerCase() !== 'false',
    getBaseUrl: () =>
      process.env.FREE_LLM_BASE_URL?.trim() ||
      'https://text.pollinations.ai/openai',
    getApiKey: () => process.env.FREE_LLM_API_KEY,
  });
}
