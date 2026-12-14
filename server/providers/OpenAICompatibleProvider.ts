import type {
  AIProviderId,
  AlertCommand,
  AppearancePatch,
  DeviceCommand,
  ExpressionId,
  GroundingSource,
  SettingsCommand,
  TokenUsageSnapshot,
} from '../../src/types/mina.ts';
import {
  resolveModelForProvider,
  resolveVoiceIdForProvider,
} from '../config/models.ts';
import {
  detectTurnResponseStyle,
  getSystemInstructionForMode,
} from '../prompts/minaPersona.ts';
import type {
  AIProvider,
  ProviderGenerateInput,
  ProviderGenerateResult,
  ProviderSynthesizeInput,
  ProviderSynthesizeResult,
  ProviderTranscribeInput,
  ProviderTranscribeResult,
} from './AIProvider.ts';
import { ProviderRequestError } from './GeminiProvider.ts';
import { extractAndStripTags, StreamingTagFilter } from './tagParser.ts';

export interface OpenAICompatibleTtsConfig {
  isConfigured: () => boolean;
  synthesizeSpeech: (
    input: ProviderSynthesizeInput
  ) => Promise<ProviderSynthesizeResult>;
}

export interface OpenAICompatibleSttConfig {
  isConfigured: () => boolean;
  transcribeAudio: (
    input: ProviderTranscribeInput
  ) => Promise<ProviderTranscribeResult>;
}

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
  tts?: OpenAICompatibleTtsConfig;
  stt?: OpenAICompatibleSttConfig;
}

interface ChatCompletionPayload {
  choices?: Array<{
    message?: { content?: string | null };
    delta?: { content?: string | null };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  x_groq?: {
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
    };
  };
  error?: { message?: string; code?: string };
}

function extractOpenAIUsage(
  rawUsage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  } | null
): TokenUsageSnapshot | undefined {
  if (!rawUsage) return undefined;
  const promptTokens = Number(rawUsage.prompt_tokens ?? 0);
  const completionTokens = Number(rawUsage.completion_tokens ?? 0);
  const totalTokens = Number(
    rawUsage.total_tokens ?? promptTokens + completionTokens
  );
  if (promptTokens === 0 && completionTokens === 0 && totalTokens === 0) {
    return undefined;
  }
  return {
    promptTokens: Math.max(0, promptTokens),
    completionTokens: Math.max(0, completionTokens),
    totalTokens: Math.max(0, totalTokens),
    estimated: false,
  };
}

function estimateUsageFromMessages(
  messages: Array<{ role: string; content: string }>,
  outputText: string
): TokenUsageSnapshot {
  const promptChars = messages.reduce((acc, m) => acc + m.content.length + 12, 0);
  const promptTokens = Math.max(1, Math.ceil(promptChars / 4));
  const completionTokens = Math.max(1, Math.ceil(outputText.length / 4));
  return {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    estimated: true,
  };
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

  isTtsConfigured(): boolean {
    return Boolean(this.cfg.tts?.isConfigured());
  }

  isSttConfigured(): boolean {
    return Boolean(this.cfg.stt?.isConfigured());
  }

  async transcribeAudio(
    input: ProviderTranscribeInput
  ): Promise<ProviderTranscribeResult> {
    if (!this.cfg.stt || !this.cfg.stt.isConfigured()) {
      throw new ProviderRequestError(
        `${this.displayName} não possui transcrição de áudio configurada no servidor.`,
        503,
        'STT_UNAVAILABLE'
      );
    }
    return this.cfg.stt.transcribeAudio(input);
  }

  async synthesizeSpeech(
    input: ProviderSynthesizeInput
  ): Promise<ProviderSynthesizeResult> {
    if (!this.cfg.tts || !this.cfg.tts.isConfigured()) {
      throw new ProviderRequestError(
        `${this.displayName} não possui síntese de voz configurada no servidor.`,
        503,
        'TTS_UNAVAILABLE'
      );
    }
    return this.cfg.tts.synthesizeSpeech(input);
  }

  private buildMessages(input: ProviderGenerateInput) {
    const systemInstruction = getSystemInstructionForMode(
      input.mode,
      input.personality,
      input.memoryFacts,
      input.screenContext,
      false,
      input.usageSummary,
      input.conversationRecallContext,
      input.capabilitiesContext,
      input.localDateTime,
      false,
      false,
      detectTurnResponseStyle(input.message)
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
    const messages = this.buildMessages(input);
    const { signal, cleanup } = createMergedSignal(input.signal, 25_000);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          messages,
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

      const usage =
        extractOpenAIUsage(data.usage ?? data.x_groq?.usage) ??
        estimateUsageFromMessages(messages, rawText);

      return {
        text: cleaned,
        model,
        expression: parsed.expression,
        appearancePatch: parsed.appearancePatch,
        alertCommand: parsed.alertCommand,
        settingsCommand: parsed.settingsCommand,
        deviceCommand: parsed.deviceCommand,
        usage,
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
    onAppearance?: (patch: AppearancePatch) => void,
    onAlert?: (alertCommand: AlertCommand) => void,
    onSettings?: (settingsCommand: SettingsCommand) => void,
    _onGrounding?: (info: {
      groundingSources: GroundingSource[];
      searchQueries?: string[];
    }) => void,
    onDevice?: (deviceCommand: DeviceCommand) => void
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
    const messages = this.buildMessages(input);
    const { signal, cleanup } = createMergedSignal(input.signal, 30_000);

    let emittedAnyChunk = false;

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          messages,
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
        if (parsed.alertCommand) onAlert?.(parsed.alertCommand);
        if (parsed.settingsCommand) onSettings?.(parsed.settingsCommand);
        if (parsed.deviceCommand) onDevice?.(parsed.deviceCommand);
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
          alertCommand: parsed.alertCommand,
          settingsCommand: parsed.settingsCommand,
          deviceCommand: parsed.deviceCommand,
          usage:
            extractOpenAIUsage(data.usage ?? data.x_groq?.usage) ??
            estimateUsageFromMessages(messages, rawText),
        };
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let fullCleanText = '';
      let resolvedExpression: ExpressionId | undefined;
      let resolvedAppearance: AppearancePatch | undefined;
      let resolvedAlert: AlertCommand | undefined;
      let resolvedSettings: SettingsCommand | undefined;
      let resolvedDevice: DeviceCommand | undefined;
      let resolvedUsage: TokenUsageSnapshot | undefined;
      const tagFilter = new StreamingTagFilter();

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const parsedStream = consumeSseJsonObjects(buffer);
        buffer = parsedStream.remainder;

        for (const payload of parsedStream.objects) {
          const chunkUsage = extractOpenAIUsage(
            payload.usage ?? payload.x_groq?.usage
          );
          if (chunkUsage) {
            resolvedUsage = chunkUsage;
          }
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
          if (filtered.alertCommand) {
            resolvedAlert = {
              ...(resolvedAlert ?? {}),
              ...filtered.alertCommand,
            };
            onAlert?.(resolvedAlert);
          }
          if (filtered.settingsCommand) {
            resolvedSettings = {
              ...(resolvedSettings ?? {}),
              ...filtered.settingsCommand,
            };
            onSettings?.(resolvedSettings);
          }
          if (filtered.deviceCommand) {
            resolvedDevice = filtered.deviceCommand;
            onDevice?.(resolvedDevice);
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
      if (tail.alertCommand) {
        resolvedAlert = {
          ...(resolvedAlert ?? {}),
          ...tail.alertCommand,
        };
        onAlert?.(resolvedAlert);
      }
      if (tail.settingsCommand) {
        resolvedSettings = {
          ...(resolvedSettings ?? {}),
          ...tail.settingsCommand,
        };
        onSettings?.(resolvedSettings);
      }
      if (tail.deviceCommand) {
        resolvedDevice = tail.deviceCommand;
        onDevice?.(resolvedDevice);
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
        alertCommand: resolvedAlert,
        settingsCommand: resolvedSettings,
        deviceCommand: resolvedDevice,
        usage: resolvedUsage ?? estimateUsageFromMessages(messages, trimmed),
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

function cleanTtsInput(text: string): string {
  const cleaned = text
    .replace(/\[\[(mood|look|alert|appearance|settings|device):[^\]]*\]\]/gi, '')
    .replace(/[*_`#]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1800);
  if (!cleaned) {
    throw new ProviderRequestError(
      'Nenhum texto disponível para síntese de voz.',
      400,
      'EMPTY_TTS_TEXT'
    );
  }
  return cleaned;
}

function wrapPcm16MonoAsWav(pcm: Buffer, sampleRate = 22050): Buffer {
  if (
    pcm.length >= 12 &&
    pcm.subarray(0, 4).toString('ascii') === 'RIFF' &&
    pcm.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    return pcm;
  }

  const header = Buffer.alloc(44);
  const byteRate = sampleRate * 2;
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

function buildSpeechEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/audio/speech')) {
    return trimmed;
  }
  return `${trimmed}/audio/speech`;
}

let cachedNvidiaVoices: { voices: string[]; fetchedAt: number } | null = null;

async function fetchNvidiaVoiceCatalog(
  synthesizeUrl: string,
  apiKey: string
): Promise<string[]> {
  if (
    cachedNvidiaVoices &&
    Date.now() - cachedNvidiaVoices.fetchedAt < 10 * 60_000
  ) {
    return cachedNvidiaVoices.voices;
  }
  try {
    const listUrl = synthesizeUrl.replace(/\/synthesize\/?$/, '/list_voices');
    const resp = await fetch(listUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!resp.ok) return [];
    const data = (await resp.json()) as Record<string, unknown>;
    const collected: string[] = [];
    for (const [key, val] of Object.entries(data)) {
      if (
        val &&
        typeof val === 'object' &&
        Array.isArray((val as { voices?: unknown }).voices)
      ) {
        for (const v of (val as { voices: unknown[] }).voices) {
          if (typeof v === 'string') collected.push(v);
        }
      } else if (Array.isArray(val)) {
        for (const v of val) {
          if (typeof v === 'string') collected.push(v);
        }
      } else if (typeof key === 'string' && key.includes('.')) {
        collected.push(key);
      }
    }
    cachedNvidiaVoices = { voices: collected, fetchedAt: Date.now() };
    return collected;
  } catch {
    return [];
  }
}

function pickNvidiaVoiceFromCatalog(
  catalog: string[],
  speakerHint: string,
  language: string
): string | null {
  if (catalog.length === 0) return null;
  const langToken = language.toUpperCase();
  const speakerLower = speakerHint.toLowerCase();

  const exactLangSpeaker = catalog.find(
    (v) =>
      v.toUpperCase().includes(langToken) &&
      v.toLowerCase().includes(speakerLower)
  );
  if (exactLangSpeaker) return exactLangSpeaker;

  const langFemale = catalog.find(
    (v) =>
      v.toUpperCase().includes(langToken) &&
      /aria|sofia|louise|mia|emma|camila|female/i.test(v)
  );
  if (langFemale) return langFemale;

  const anyLang = catalog.find((v) => v.toUpperCase().includes(langToken));
  if (anyLang) return anyLang;

  const anySpeaker = catalog.find((v) =>
    v.toLowerCase().includes(speakerLower)
  );
  if (anySpeaker) return anySpeaker;

  return catalog[0] ?? null;
}

async function synthesizeNvidiaMagpieSpeech(
  input: ProviderSynthesizeInput
): Promise<ProviderSynthesizeResult> {
  const apiKey = process.env.NVIDIA_API_KEY?.trim();
  if (!apiKey) {
    throw new ProviderRequestError(
      'A chave NVIDIA_API_KEY não está configurada no servidor.',
      503,
      'MISSING_API_KEY'
    );
  }

  const cleanText = cleanTtsInput(input.text);
  const functionId =
    process.env.NVIDIA_TTS_FUNCTION_ID?.trim() ||
    '877104f7-e885-42b9-8de8-f6e4c6303969';
  const endpoint =
    process.env.NVIDIA_TTS_URL?.trim() ||
    `https://${functionId}.invocation.api.nvcf.nvidia.com/v1/audio/synthesize`;

  const configuredLang = process.env.NVIDIA_TTS_LANGUAGE?.trim() || 'pt-BR';
  const speaker = resolveVoiceIdForProvider('nvidia', input.voiceName);
  const sampleRateHz = 22050;

  const callNvidiaTts = async (language: string, voice: string) => {
    const form = new FormData();
    form.append('text', cleanText);
    form.append('language', language);
    form.append('voice', voice);
    form.append('encoding', 'LINEAR_PCM');
    form.append('sample_rate_hz', String(sampleRateHz));

    const { signal, cleanup } = createMergedSignal(undefined, 25_000);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
        body: form,
        signal,
      });
      return response;
    } finally {
      cleanup();
    }
  };

  const primaryVoice =
    configuredLang.toLowerCase().startsWith('pt')
      ? `Magpie-Multilingual.PT-BR.${speaker}`
      : `Magpie-Multilingual.EN-US.${speaker}`;

  let response = await callNvidiaTts(configuredLang, primaryVoice);

  if (response.status === 400 || response.status === 404 || response.status === 422) {
    const catalog = await fetchNvidiaVoiceCatalog(endpoint, apiKey);
    const discovered = pickNvidiaVoiceFromCatalog(
      catalog,
      speaker,
      configuredLang
    );
    if (discovered && discovered !== primaryVoice) {
      response = await callNvidiaTts(configuredLang, discovered);
    } else {
      const fallbackEnVoice = `Magpie-Multilingual.EN-US.${speaker}`;
      if (fallbackEnVoice !== primaryVoice) {
        response = await callNvidiaTts('en-US', fallbackEnVoice);
      }
    }
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw classifyHttpFailure('NVIDIA NIM TTS', response.status, errText);
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const rawBuffer = Buffer.from(await response.arrayBuffer());
  if (rawBuffer.length === 0) {
    throw new ProviderRequestError(
      'NVIDIA NIM TTS retornou um áudio vazio.',
      502,
      'EMPTY_TTS_AUDIO'
    );
  }

  const isMp3OrOgg =
    contentType.includes('mpeg') ||
    contentType.includes('mp3') ||
    contentType.includes('ogg');
  const finalBuffer = isMp3OrOgg
    ? rawBuffer
    : wrapPcm16MonoAsWav(rawBuffer, sampleRateHz);

  const inputTokens = Math.max(1, Math.ceil(cleanText.length / 4));
  return {
    audioBase64: finalBuffer.toString('base64'),
    mimeType: isMp3OrOgg ? contentType.split(';')[0] : 'audio/wav',
    model: 'nvidia/magpie-tts-multilingual',
    usage: {
      promptTokens: inputTokens,
      completionTokens: 0,
      totalTokens: inputTokens,
      estimated: true,
    },
  };
}

async function synthesizeOpenAISpeechEndpoint(params: {
  providerName: string;
  endpoint: string;
  apiKey?: string;
  requiresKey: boolean;
  model: string;
  voice: string;
  text: string;
  responseFormat: 'wav' | 'mp3';
  extraHeaders?: Record<string, string>;
}): Promise<ProviderSynthesizeResult> {
  const cleanText = cleanTtsInput(params.text);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(params.extraHeaders ?? {}),
  };
  if (params.apiKey?.trim()) {
    headers.Authorization = `Bearer ${params.apiKey.trim()}`;
  } else if (params.requiresKey) {
    throw new ProviderRequestError(
      `A chave de API de ${params.providerName} não está configurada no servidor.`,
      503,
      'MISSING_API_KEY'
    );
  }

  const { signal, cleanup } = createMergedSignal(undefined, 25_000);
  try {
    const response = await fetch(params.endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: params.model,
        input: cleanText,
        voice: params.voice,
        response_format: params.responseFormat,
      }),
      signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw classifyHttpFailure(params.providerName, response.status, errText);
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length === 0) {
      throw new ProviderRequestError(
        `${params.providerName} retornou um áudio vazio.`,
        502,
        'EMPTY_TTS_AUDIO'
      );
    }

    const headerMime = (response.headers.get('content-type') || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const mimeType = headerMime.startsWith('audio/')
      ? headerMime
      : params.responseFormat === 'mp3'
        ? 'audio/mpeg'
        : 'audio/wav';

    const inputTokens = Math.max(1, Math.ceil(cleanText.length / 4));
    return {
      audioBase64: buffer.toString('base64'),
      mimeType,
      model: params.model,
      usage: {
        promptTokens: inputTokens,
        completionTokens: 0,
        totalTokens: inputTokens,
        estimated: true,
      },
    };
  } catch (err) {
    if (err instanceof ProviderRequestError) throw err;
    throw new ProviderRequestError(
      `Falha de conexão com ${params.providerName}.`,
      503,
      'UPSTREAM_UNAVAILABLE'
    );
  } finally {
    cleanup();
  }
}

export function createNvidiaProvider(): OpenAICompatibleProvider {
  return new OpenAICompatibleProvider({
    id: 'nvidia',
    displayName: 'NVIDIA NIM',
    description:
      'Modelos hospedados na infraestrutura NVIDIA NIM (Llama 3.3, Nemotron, Qwen 2.5) e voz Magpie-TTS.',
    envHint: 'NVIDIA_API_KEY',
    requiresKey: true,
    getBaseUrl: () =>
      process.env.NVIDIA_BASE_URL?.trim() ||
      'https://integrate.api.nvidia.com/v1',
    getApiKey: () => process.env.NVIDIA_API_KEY,
    tts: {
      isConfigured: () => Boolean(process.env.NVIDIA_API_KEY?.trim()),
      synthesizeSpeech: synthesizeNvidiaMagpieSpeech,
    },
  });
}

function buildTranscriptionEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/audio/transcriptions')) {
    return trimmed;
  }
  return `${trimmed}/audio/transcriptions`;
}

function guessAudioExtFromMime(mimeType: string): string {
  const clean = mimeType.toLowerCase();
  if (clean.includes('mp4') || clean.includes('m4a')) return 'm4a';
  if (clean.includes('ogg')) return 'ogg';
  if (clean.includes('wav')) return 'wav';
  if (clean.includes('mpeg') || clean.includes('mp3')) return 'mp3';
  return 'webm';
}

async function transcribeOpenAIAudioEndpoint(params: {
  providerName: string;
  endpoint: string;
  apiKey?: string;
  model: string;
  audioBase64: string;
  mimeType: string;
}): Promise<ProviderTranscribeResult> {
  const apiKey = params.apiKey?.trim();
  if (!apiKey) {
    throw new ProviderRequestError(
      `A chave de API de ${params.providerName} não está configurada no servidor.`,
      503,
      'MISSING_API_KEY'
    );
  }

  const audioBuffer = Buffer.from(params.audioBase64, 'base64');
  if (audioBuffer.length === 0) {
    throw new ProviderRequestError(
      'Áudio vazio enviado para transcrição.',
      400,
      'EMPTY_AUDIO'
    );
  }

  const cleanMime = (params.mimeType || 'audio/webm').split(';')[0].trim();
  const ext = guessAudioExtFromMime(cleanMime);
  const form = new FormData();
  const blob = new Blob([audioBuffer], { type: cleanMime });
  form.append('file', blob, `audio.${ext}`);
  form.append('model', params.model);
  form.append('language', 'pt');
  form.append('temperature', '0');

  const { signal, cleanup } = createMergedSignal(undefined, 25_000);
  try {
    const response = await fetch(params.endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: form,
      signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw classifyHttpFailure(params.providerName, response.status, errText);
    }

    const payload = (await response.json().catch(() => ({}))) as {
      text?: string;
    };
    const transcriptText = (payload.text ?? '').trim();
    const completionTokens = Math.max(0, Math.ceil(transcriptText.length / 4));
    const audioPromptTokens = Math.max(1, Math.round(audioBuffer.length / 2200));
    return {
      text: transcriptText,
      model: params.model,
      usage: {
        promptTokens: audioPromptTokens,
        completionTokens,
        totalTokens: audioPromptTokens + completionTokens,
        estimated: true,
      },
    };
  } catch (err) {
    if (err instanceof ProviderRequestError) throw err;
    throw new ProviderRequestError(
      `Falha de conexão com ${params.providerName}.`,
      503,
      'UPSTREAM_UNAVAILABLE'
    );
  } finally {
    cleanup();
  }
}

export function createGroqProvider(): OpenAICompatibleProvider {
  return new OpenAICompatibleProvider({
    id: 'groq',
    displayName: 'Groq (Free Tier)',
    description:
      'Inferência ultrarrápida com cota gratuita compatível com OpenAI, Whisper Large v3 Turbo e voz Orpheus.',
    envHint: 'GROQ_API_KEY',
    requiresKey: true,
    getBaseUrl: () =>
      process.env.GROQ_BASE_URL?.trim() || 'https://api.groq.com/openai/v1',
    getApiKey: () => process.env.GROQ_API_KEY,
    stt: {
      isConfigured: () => Boolean(process.env.GROQ_API_KEY?.trim()),
      transcribeAudio: (input) =>
        transcribeOpenAIAudioEndpoint({
          providerName: 'Groq Whisper',
          endpoint: buildTranscriptionEndpoint(
            process.env.GROQ_BASE_URL?.trim() || 'https://api.groq.com/openai/v1'
          ),
          apiKey: process.env.GROQ_API_KEY,
          model:
            process.env.GROQ_STT_MODEL_ID?.trim() || 'whisper-large-v3-turbo',
          audioBase64: input.audioBase64,
          mimeType: input.mimeType,
        }),
    },
    tts: {
      isConfigured: () => Boolean(process.env.GROQ_API_KEY?.trim()),
      synthesizeSpeech: (input) =>
        synthesizeOpenAISpeechEndpoint({
          providerName: 'Groq TTS',
          endpoint: buildSpeechEndpoint(
            process.env.GROQ_BASE_URL?.trim() || 'https://api.groq.com/openai/v1'
          ),
          apiKey: process.env.GROQ_API_KEY,
          requiresKey: true,
          model:
            process.env.GROQ_TTS_MODEL_ID?.trim() ||
            'canopylabs/orpheus-v1-english',
          voice: resolveVoiceIdForProvider('groq', input.voiceName),
          text: input.text,
          responseFormat: 'wav',
        }),
    },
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
    tts: {
      isConfigured: () =>
        Boolean(
          process.env.OPENROUTER_TTS_URL?.trim() &&
            process.env.OPENROUTER_API_KEY?.trim()
        ),
      synthesizeSpeech: (input) =>
        synthesizeOpenAISpeechEndpoint({
          providerName: 'OpenRouter TTS',
          endpoint: buildSpeechEndpoint(
            process.env.OPENROUTER_TTS_URL?.trim() || ''
          ),
          apiKey: process.env.OPENROUTER_API_KEY,
          requiresKey: true,
          model: process.env.OPENROUTER_TTS_MODEL_ID?.trim() || 'tts-1',
          voice: resolveVoiceIdForProvider('openrouter', input.voiceName),
          text: input.text,
          responseFormat: 'mp3',
        }),
    },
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
    tts: {
      isConfigured: () => Boolean(process.env.FREE_LLM_TTS_URL?.trim()),
      synthesizeSpeech: (input) =>
        synthesizeOpenAISpeechEndpoint({
          providerName: 'Free TTS API',
          endpoint: buildSpeechEndpoint(
            process.env.FREE_LLM_TTS_URL?.trim() || ''
          ),
          apiKey: process.env.FREE_LLM_API_KEY,
          requiresKey: false,
          model: process.env.FREE_LLM_TTS_MODEL_ID?.trim() || 'tts-1',
          voice: resolveVoiceIdForProvider('free-llm', input.voiceName),
          text: input.text,
          responseFormat: 'mp3',
        }),
    },
  });
}
