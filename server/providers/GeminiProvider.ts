import { GoogleGenAI, ThinkingLevel, type Content } from '@google/genai';
import {
  resolveGeminiModelId,
  resolveVoiceIdForProvider,
  TRANSCRIBE_GEMINI_MODEL,
  TTS_GEMINI_MODEL,
} from '../config/models.ts';
import {
  detectTurnResponseStyle,
  getSystemInstructionForMode,
} from '../prompts/minaPersona.ts';
import {
  extractAndStripTags,
  StreamingTagFilter,
  VALID_EXPRESSIONS,
} from './tagParser.ts';
import type {
  AlertCommand,
  AppearancePatch,
  DeviceCommand,
  ExpressionId,
  GroundingSource,
  OutfitId,
  OutfitVariationId,
  SettingsCommand,
  SkinId,
  TokenUsageSnapshot,
  VisualSnapshot,
} from '../../src/types/mina.ts';
import type {
  AIProvider,
  ProviderConversationTurn,
  ProviderGenerateInput,
  ProviderGenerateResult,
  ProviderSynthesizeInput,
  ProviderSynthesizeResult,
  ProviderTranscribeInput,
  ProviderTranscribeResult,
} from './AIProvider.ts';

export class ProviderRequestError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(message: string, statusCode = 500, code = 'PROVIDER_ERROR') {
    super(message);
    this.name = 'ProviderRequestError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

const MAX_RETRIES = 2;
const RETRY_BASE_DELAY_MS = 450;

const VOICE_PERSONA_STYLES: Record<string, string> = {
  Leda: 'Voice character: bright, sweet, youthful 22-year-old Brazilian soprano with clear melodic cadence.',
  Laomedeia: 'Voice character: sparkling, fast-paced, upbeat young Brazilian woman with high energetic lift.',
  Aoede: 'Voice character: airy, smooth, effortlessly conversational young Brazilian woman with relaxed rhythm.',
  Despina: 'Voice character: soft, breathy, velvety gentle Brazilian woman with soothing intimate warmth.',
  Achernar: 'Voice character: delicate, tender, quiet-spoken young Brazilian woman with close affectionate softness.',
  Autonoe: 'Voice character: radiant, crisp, smiling Brazilian woman with cheerful open vowels.',
  Vindemiatrix: 'Voice character: calm, grounded, poised mezzo-soprano Brazilian woman with serene maturity.',
  Sulafat: 'Voice character: rich, warm, embracing young Brazilian woman with heartfelt closeness.',
  Zephyr: 'Voice character: light, silky, expressive Brazilian woman with delicate pitch movement.',
  Kore: 'Voice character: clear, composed, articulate Brazilian alto-mezzo with steady confident diction.',
  Puck: 'Voice character: playful, cheeky, dynamic youthful voice with punchy rhythmic bounce.',
};

const EXPRESSION_VOCAL_STYLES: Record<ExpressionId, string> = {
  normal:
    'Emotional delivery: warm, natural, friendly conversational tone in Brazilian Portuguese with gentle melodic rise and fall.',
  happy:
    'Emotional delivery: genuinely happy with a bright audible smile, lively upward intonation and joyful warmth.',
  excited:
    'Emotional delivery: bursting with genuine excitement, faster upbeat tempo, sparkling energetic inflection.',
  smiling:
    'Emotional delivery: affectionate, welcoming soft smile audible in every phrase with gentle expressive pacing.',
  curious:
    'Emotional delivery: genuinely intrigued and inquisitive, playful questioning rise at the end of phrases.',
  surprised:
    'Emotional delivery: spontaneous startled gasp of surprise, bright animated pitch jump and lively reaction.',
  shy:
    'Emotional delivery: softly flustered, sweet, slightly bashful and gentle hesitation with tender lowered volume.',
  thoughtful:
    'Emotional delivery: reflective, calm and unhurried with thoughtful micro-pauses.',
  sleepy:
    'Emotional delivery: drowsy, soft, cozy slow late-night delivery with relaxed gentle sighs.',
  sad:
    'Emotional delivery: tender, empathetic, softly melancholic with gentle downward cadence.',
  angry:
    'Emotional delivery: playfully pouting, candid and slightly firm yet sweet.',
  affectionate:
    'Emotional delivery: deeply tender, fond, caring and warm with soft smiling closeness.',
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildThinkingConfig(
  model: string
): { thinkingLevel: ThinkingLevel } | undefined {
  if (model === 'gemini-3.1-flash-lite') {
    return { thinkingLevel: ThinkingLevel.MINIMAL };
  }
  if (model.startsWith('gemini-4-')) {
    return { thinkingLevel: ThinkingLevel.LOW };
  }
  return undefined;
}

function extractGeminiUsage(
  meta?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  } | null
): TokenUsageSnapshot | undefined {
  if (!meta) return undefined;
  const promptTokens = Number(meta.promptTokenCount ?? 0);
  const completionTokens = Number(meta.candidatesTokenCount ?? 0);
  const totalTokens = Number(
    meta.totalTokenCount ?? promptTokens + completionTokens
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

interface RawGroundingCandidate {
  groundingMetadata?: {
    groundingChunks?: Array<{
      web?: {
        uri?: string;
        title?: string;
      };
    }>;
    webSearchQueries?: string[];
  };
}

function extractGroundingMetadata(
  candidates?: RawGroundingCandidate[] | null
): { groundingSources: GroundingSource[]; searchQueries: string[] } {
  const meta = candidates?.[0]?.groundingMetadata;
  if (!meta) {
    return { groundingSources: [], searchQueries: [] };
  }

  const seenUris = new Set<string>();
  const groundingSources: GroundingSource[] = [];

  for (const chunk of meta.groundingChunks ?? []) {
    const rawUri = chunk?.web?.uri?.trim();
    if (!rawUri || !/^https?:\/\//i.test(rawUri) || seenUris.has(rawUri)) {
      continue;
    }
    seenUris.add(rawUri);
    let title = chunk?.web?.title?.trim() ?? '';
    if (!title) {
      try {
        title = new URL(rawUri).hostname.replace(/^www\./, '');
      } catch {
        title = 'Fonte Google';
      }
    }
    groundingSources.push({ title: title.slice(0, 90), uri: rawUri });
    if (groundingSources.length >= 5) break;
  }

  const seenQueries = new Set<string>();
  const searchQueries: string[] = [];
  for (const q of meta.webSearchQueries ?? []) {
    const clean = typeof q === 'string' ? q.trim() : '';
    if (!clean || seenQueries.has(clean.toLowerCase())) continue;
    seenQueries.add(clean.toLowerCase());
    searchQueries.push(clean.slice(0, 120));
    if (searchQueries.length >= 4) break;
  }

  return { groundingSources, searchQueries };
}

const WEATHER_EXCLUSION_REGEX =
  /\b(?:faz|fazer|fazia|h[aá]|muito|pouco|sem|passar|perder|ganhar|mesmo|todo|livre|bom|mau|curto|longo|quanto)\s+tempo\b/i;

const WEATHER_SEARCH_REGEX =
  /(?:previs[aã]o\s+(?:do\s+tempo|detalhada|completa|simplificada|simples|de\s+hoje|de\s+amanh[aã]|de\s+chuva|para)|como\s+(?:est[aá]|t[aá]|fica|vai\s+ficar)\s+(?:o\s+)?(?:tempo|clima)|qual\s+(?:o|a)\s+(?:clima|previs[aã]o)|vai\s+chover|chovendo|temperatura|sensa[cç][aã]o\s+t[eé]rmica|clima\b|umidade\s+do\s+ar|indice\s+uv|índice\s+uv|weather|forecast|\btempo\s+(?:hoje|amanh[aã]|agora|em|na|no|para)\b)/i;

const CURRENCY_SEARCH_REGEX =
  /(?:cota[cç][aã]o|c[aâ]mbio|d[oó]lar|euro\b|euros\b|libra\s+esterlina|\biene\b|\byen\b|\bpeso\b|franco\s+su[ií][cç]o|\byuan\b|\bbitcoin\b|\bbtc\b|\bethereum\b|\beth\b|criptomoeda|converte[r]?|convers[aã]o\s+(?:de\s+)?moeda|\busd\b|\bbrl\b|\beur\b|\bgbp\b|\bjpy\b|\bcad\b|\baud\b|quanto\s+(?:t[aá]|est[aá]|vale)\s+(?:o|um|1)\s+(?:d[oó]lar|euro|libra|iene|bitcoin)|exchange\s+rate)/i;

const REALTIME_WEB_SEARCH_REGEX =
  /(?:pesquis[ae]|busque|busca\s+no\s+google|procur[ae]\s+no\s+google|no\s+google|not[ií]cia|not[ií]cias|[uú]ltimas?\s+novidades|placar|resultado\s+do\s+jogo|campeonato|tabela\s+do\s+brasileir[aã]o|ibovespa|taxa\s+selic|bolsa\s+de\s+valores|quem\s+ganhou|hor[aá]rio\s+(?:atual|agora|em)|fuso\s+hor[aá]rio|pre[cç]o\s+atual|lan[cç]amento\s+recente|\bhoje\s+(?:no\s+mundo|em)\b)/i;

const SHORT_FOLLOWUP_REGEX =
  /^(?:e\s+(?:amanh[aã]|depois|semana|hoje|agora|o\s+\w+|a\s+\w+|em\s+\w+|na\s+\w+|no\s+\w+|para\s+\w+|pra\s+\w+|\d+)|qual\s+(?:a\s+)?(?:m[ií]nima|m[aá]xima|previs[aã]o|cota[cç][aã]o|valor)|converte?\s+|quanto\s+(?:d[aá]|fica|t[aá])\b|(?:poderia|pode|consegue|me\s+d[aá]|me\s+diz|quero|manda).*(?:detalhad|complet|simples|resumid|curt|mais\s+detalhes)|vers[aã]o\s+(?:simples|detalhada|completa|curta)|(?:agora\s+)?(?:detalhad[oa]|resumid[oa]|simples)\b)/i;

function matchesSearchTopic(text: string): boolean {
  const normalized = text.trim();
  if (!normalized) return false;
  if (CURRENCY_SEARCH_REGEX.test(normalized)) return true;
  if (REALTIME_WEB_SEARCH_REGEX.test(normalized)) return true;
  const cleanedWeather = normalized.replace(WEATHER_EXCLUSION_REGEX, ' ');
  return WEATHER_SEARCH_REGEX.test(cleanedWeather);
}

export function shouldQueryGoogleSearch(
  message: string,
  history?: ProviderConversationTurn[]
): boolean {
  if (matchesSearchTopic(message)) {
    return true;
  }

  const trimmed = message.trim();
  if (trimmed.length <= 140 && SHORT_FOLLOWUP_REGEX.test(trimmed) && history?.length) {
    const recentTurns = history.slice(-3);
    if (recentTurns.some((turn) => matchesSearchTopic(turn.content))) {
      return true;
    }
  }

  return false;
}

function isSearchToolQuotaOrUnsupported(
  err: unknown,
  classified: ProviderRequestError
): boolean {
  if (classified.code === 'RESOURCE_EXHAUSTED' || classified.statusCode === 429) {
    return true;
  }
  const raw = (err instanceof Error ? err.message : String(err ?? '')).toUpperCase();
  return (
    (raw.includes('GOOGLE_SEARCH') ||
      raw.includes('SEARCH') ||
      raw.includes('GROUNDING') ||
      raw.includes('TOOL')) &&
    (raw.includes('400') ||
      raw.includes('INVALID_ARGUMENT') ||
      raw.includes('UNSUPPORTED') ||
      raw.includes('PERMISSION'))
  );
}

function formatHistoryToContents(
  history: ProviderConversationTurn[],
  latestMessage: string,
  visualSnapshot?: VisualSnapshot
): Content[] {
  const sanitizedTurns: Content[] = history
    .filter((turn) => turn.content.trim().length > 0)
    .slice(-24)
    .map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content }],
    }));

  const userParts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (visualSnapshot?.data) {
    userParts.push({
      inlineData: {
        mimeType: visualSnapshot.mimeType || 'image/jpeg',
        data: visualSnapshot.data,
      },
    });
  }

  userParts.push({ text: latestMessage });

  sanitizedTurns.push({
    role: 'user',
    parts: userParts,
  });

  return sanitizedTurns;
}

function classifyGeminiError(error: unknown): ProviderRequestError {
  if (error instanceof ProviderRequestError) {
    return error;
  }

  const rawMessage =
    error instanceof Error ? error.message : String(error ?? 'Erro desconhecido');
  const upper = rawMessage.toUpperCase();

  if (
    upper.includes('API_KEY_INVALID') ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('403') ||
    upper.includes('API KEY NOT VALID')
  ) {
    return new ProviderRequestError(
      'A chave da API Gemini configurada no servidor parece inválida ou sem permissão. Verifique Settings > Secrets.',
      403,
      'API_KEY_INVALID'
    );
  }

  if (upper.includes('RESOURCE_EXHAUSTED') || upper.includes('429')) {
    return new ProviderRequestError(
      'Limite de requisições da API Gemini atingido no momento. Aguarde alguns instantes e tente novamente.',
      429,
      'RESOURCE_EXHAUSTED'
    );
  }

  if (upper.includes('NOT_FOUND') || upper.includes('404')) {
    return new ProviderRequestError(
      'O identificador de modelo Gemini solicitado não está disponível. Verifique a configuração de modelo no servidor.',
      404,
      'MODEL_NOT_FOUND'
    );
  }

  if (
    upper.includes('UNAVAILABLE') ||
    upper.includes('503') ||
    upper.includes('500') ||
    upper.includes('ECONNRESET') ||
    upper.includes('FETCH FAILED')
  ) {
    return new ProviderRequestError(
      'Instabilidade temporária na comunicação com a API Gemini. Tente enviar novamente em instantes.',
      503,
      'UPSTREAM_UNAVAILABLE'
    );
  }

  return new ProviderRequestError(
    `Falha ao processar resposta com o Gemini: ${rawMessage}`,
    500,
    'GEMINI_ERROR'
  );
}

function isRetryable(err: ProviderRequestError): boolean {
  return err.statusCode === 503 || err.statusCode === 500;
}

let cachedStandardAi: GoogleGenAI | null = null;
let cachedTtsAi: GoogleGenAI | null = null;
let cachedKey: string | null = null;

function ensureClients(): { ai: GoogleGenAI; ttsAi: GoogleGenAI } {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new ProviderRequestError(
      'A variável de ambiente GEMINI_API_KEY não está configurada no servidor. Adicione sua chave no painel Secrets do Google AI Studio.',
      500,
      'MISSING_API_KEY'
    );
  }

  if (!cachedStandardAi || !cachedTtsAi || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedStandardAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    // speechMetadata e speechConfig exigem apiVersion: "v1beta"
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  return { ai: cachedStandardAi, ttsAi: cachedTtsAi };
}

export class GeminiProvider implements AIProvider {
  readonly id = 'gemini' as const;
  readonly displayName = 'Google Gemini';

  isConfigured(): boolean {
    return Boolean(process.env.GEMINI_API_KEY?.trim());
  }

  isTtsConfigured(): boolean {
    return this.isConfigured();
  }

  async generateReply(
    input: ProviderGenerateInput
  ): Promise<ProviderGenerateResult> {
    const { ai } = ensureClients();
    const model = resolveGeminiModelId(input.modelId);
    const wantGoogleSearch =
      input.webSearchEnabled !== false &&
      shouldQueryGoogleSearch(input.message, input.history);
    const turnResponseStyle = detectTurnResponseStyle(input.message);
    let activeGoogleSearch = wantGoogleSearch;
    let searchQuotaExceeded = false;

    const buildInstruction = () =>
      getSystemInstructionForMode(
        input.mode,
        input.personality,
        input.memoryFacts,
        input.screenContext,
        Boolean(input.visualSnapshot?.data),
        input.usageSummary,
        input.conversationRecallContext,
        input.capabilitiesContext,
        input.localDateTime,
        activeGoogleSearch,
        searchQuotaExceeded,
        turnResponseStyle
      );

    const contents = formatHistoryToContents(
      input.history,
      input.message,
      input.visualSnapshot
    );

    let lastError: ProviderRequestError | null = null;
    let searchFallbackDone = false;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        const thinkingConfig = buildThinkingConfig(model);
        const response = await ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction: buildInstruction(),
            ...(activeGoogleSearch ? { tools: [{ googleSearch: {} }] } : {}),
            ...(thinkingConfig ? { thinkingConfig } : {}),
            abortSignal: input.signal,
          },
        });

        const parsed = extractAndStripTags((response.text ?? '').trim());
        const text = parsed.cleaned.trim();
        if (!text) {
          throw new ProviderRequestError(
            'O Gemini retornou uma resposta vazia para esta mensagem.',
            502,
            'EMPTY_RESPONSE'
          );
        }

        const grounding = extractGroundingMetadata(
          response.candidates as RawGroundingCandidate[] | undefined
        );

        return {
          text,
          model,
          expression: parsed.expression,
          appearancePatch: parsed.appearancePatch,
          alertCommand: parsed.alertCommand,
          settingsCommand: parsed.settingsCommand,
          deviceCommand: parsed.deviceCommand,
          ...(grounding.groundingSources.length > 0
            ? { groundingSources: grounding.groundingSources }
            : {}),
          ...(grounding.searchQueries.length > 0
            ? { searchQueries: grounding.searchQueries }
            : {}),
          usage: extractGeminiUsage(response.usageMetadata),
        };
      } catch (err) {
        const classified = classifyGeminiError(err);
        lastError = classified;

        if (
          activeGoogleSearch &&
          !searchFallbackDone &&
          isSearchToolQuotaOrUnsupported(err, classified)
        ) {
          searchFallbackDone = true;
          activeGoogleSearch = false;
          searchQuotaExceeded = true;
          attempt = -1;
          continue;
        }

        if (attempt < MAX_RETRIES && isRetryable(classified)) {
          await sleep(RETRY_BASE_DELAY_MS * Math.pow(2, attempt));
          continue;
        }
        throw classified;
      }
    }

    throw (
      lastError ??
      new ProviderRequestError('Erro inesperado ao consultar o Gemini.')
    );
  }

  async streamReply(
    input: ProviderGenerateInput,
    onDelta: (chunkText: string) => void,
    onSentiment?: (expression: ExpressionId) => void,
    onAppearance?: (patch: AppearancePatch) => void,
    onAlert?: (alertCommand: AlertCommand) => void,
    onSettings?: (settingsCommand: SettingsCommand) => void,
    onGrounding?: (info: {
      groundingSources: GroundingSource[];
      searchQueries?: string[];
    }) => void,
    onDevice?: (deviceCommand: DeviceCommand) => void
  ): Promise<ProviderGenerateResult> {
    const { ai } = ensureClients();
    const model = resolveGeminiModelId(input.modelId);
    const wantGoogleSearch =
      input.webSearchEnabled !== false &&
      shouldQueryGoogleSearch(input.message, input.history);
    const turnResponseStyle = detectTurnResponseStyle(input.message);
    let activeGoogleSearch = wantGoogleSearch;
    let searchQuotaExceeded = false;

    const buildInstruction = () =>
      getSystemInstructionForMode(
        input.mode,
        input.personality,
        input.memoryFacts,
        input.screenContext,
        Boolean(input.visualSnapshot?.data),
        input.usageSummary,
        input.conversationRecallContext,
        input.capabilitiesContext,
        input.localDateTime,
        activeGoogleSearch,
        searchQuotaExceeded,
        turnResponseStyle
      );

    const contents = formatHistoryToContents(
      input.history,
      input.message,
      input.visualSnapshot
    );

    let lastError: ProviderRequestError | null = null;
    let searchFallbackDone = false;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      let emittedAnyChunk = false;
      let resolvedExpression: ExpressionId | undefined;
      let resolvedAppearance: AppearancePatch | undefined;
      let resolvedAlert: AlertCommand | undefined;
      let resolvedSettings: SettingsCommand | undefined;
      let resolvedDevice: DeviceCommand | undefined;
      let resolvedGroundingSources: GroundingSource[] = [];
      let resolvedSearchQueries: string[] = [];
      let resolvedUsage: TokenUsageSnapshot | undefined;
      let fullCleanText = '';
      const tagFilter = new StreamingTagFilter();

      try {
        const thinkingConfig = buildThinkingConfig(model);
        const stream = await ai.models.generateContentStream({
          model,
          contents,
          config: {
            systemInstruction: buildInstruction(),
            ...(activeGoogleSearch ? { tools: [{ googleSearch: {} }] } : {}),
            ...(thinkingConfig ? { thinkingConfig } : {}),
            abortSignal: input.signal,
          },
        });

        for await (const chunk of stream) {
          const chunkUsage = extractGeminiUsage(chunk.usageMetadata);
          if (chunkUsage) {
            resolvedUsage = chunkUsage;
          }

          const chunkGrounding = extractGroundingMetadata(
            chunk.candidates as RawGroundingCandidate[] | undefined
          );
          if (
            chunkGrounding.groundingSources.length > 0 ||
            chunkGrounding.searchQueries.length > 0
          ) {
            const seenUri = new Set(resolvedGroundingSources.map((s) => s.uri));
            for (const src of chunkGrounding.groundingSources) {
              if (!seenUri.has(src.uri) && resolvedGroundingSources.length < 5) {
                seenUri.add(src.uri);
                resolvedGroundingSources.push(src);
              }
            }
            const seenQ = new Set(
              resolvedSearchQueries.map((q) => q.toLowerCase())
            );
            for (const q of chunkGrounding.searchQueries) {
              if (!seenQ.has(q.toLowerCase()) && resolvedSearchQueries.length < 4) {
                seenQ.add(q.toLowerCase());
                resolvedSearchQueries.push(q);
              }
            }
            onGrounding?.({
              groundingSources: [...resolvedGroundingSources],
              searchQueries:
                resolvedSearchQueries.length > 0
                  ? [...resolvedSearchQueries]
                  : undefined,
            });
          }

          const piece = chunk.text ?? '';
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
            'O Gemini encerrou o fluxo sem texto de resposta.',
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
          ...(resolvedGroundingSources.length > 0
            ? { groundingSources: resolvedGroundingSources }
            : {}),
          ...(resolvedSearchQueries.length > 0
            ? { searchQueries: resolvedSearchQueries }
            : {}),
          usage: resolvedUsage,
        };
      } catch (err) {
        if (input.signal?.aborted) {
          throw new ProviderRequestError(
            'Solicitação interrompida pelo usuário.',
            499,
            'ABORTED'
          );
        }
        const classified = classifyGeminiError(err);
        lastError = classified;

        if (
          !emittedAnyChunk &&
          activeGoogleSearch &&
          !searchFallbackDone &&
          isSearchToolQuotaOrUnsupported(err, classified)
        ) {
          searchFallbackDone = true;
          activeGoogleSearch = false;
          searchQuotaExceeded = true;
          attempt = -1;
          continue;
        }

        if (
          !emittedAnyChunk &&
          attempt < MAX_RETRIES &&
          isRetryable(classified)
        ) {
          await sleep(RETRY_BASE_DELAY_MS * Math.pow(2, attempt));
          continue;
        }
        throw classified;
      }
    }

    throw (
      lastError ??
      new ProviderRequestError(
        'Erro inesperado durante o streaming com o Gemini.'
      )
    );
  }

  async transcribeAudio(
    input: ProviderTranscribeInput
  ): Promise<ProviderTranscribeResult> {
    const { ai } = ensureClients();
    const cleanBase64 = input.audioBase64.trim();
    const mimeType = input.mimeType.trim() || 'audio/webm';

    if (!cleanBase64) {
      throw new ProviderRequestError(
        'Nenhum áudio foi enviado para transcrição.',
        400,
        'EMPTY_AUDIO'
      );
    }

    let lastError: ProviderRequestError | null = null;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        const transcribeThinking = buildThinkingConfig(TRANSCRIBE_GEMINI_MODEL);
        const response = await ai.models.generateContent({
          model: TRANSCRIBE_GEMINI_MODEL,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: cleanBase64,
                },
              },
              {
                text: 'Transcreva literalmente apenas a fala humana audível neste áudio, no idioma original falado, sem comentários extras. Se houver apenas silêncio, ruído de fundo ou nenhuma palavra inteligível, responda exatamente com [SILENCE]. Não invente palavras.',
              },
            ],
          },
          ...(transcribeThinking
            ? { config: { thinkingConfig: transcribeThinking } }
            : {}),
        });

        const raw = (response.text ?? '').trim();
        const text =
          raw === '[SILENCE]' || raw === '""' || raw === "''" ? '' : raw;
        return {
          text,
          model: TRANSCRIBE_GEMINI_MODEL,
          usage: extractGeminiUsage(response.usageMetadata),
        };
      } catch (err) {
        const classified = classifyGeminiError(err);
        lastError = classified;

        if (attempt < MAX_RETRIES && isRetryable(classified)) {
          await sleep(RETRY_BASE_DELAY_MS * Math.pow(2, attempt));
          continue;
        }
        throw classified;
      }
    }

    throw (
      lastError ??
      new ProviderRequestError('Erro inesperado ao transcrever o áudio.')
    );
  }

  async synthesizeSpeech(
    input: ProviderSynthesizeInput
  ): Promise<ProviderSynthesizeResult> {
    const { ttsAi } = ensureClients();
    const cleanText = input.text
      .replace(/\[\[(mood|look|alert|settings|device):[^\]]*\]\]/gi, '')
      .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/gi, '$1')
      .replace(/https?:\/\/\S+/gi, '')
      .replace(/\[(\d+(?:,\s*\d+)*)\]/g, '')
      .replace(/[*_`#]+/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800);

    if (!cleanText) {
      throw new ProviderRequestError(
        'Nenhum texto disponível para síntese de voz.',
        400,
        'EMPTY_TTS_TEXT'
      );
    }

    const expression =
      input.expression && VALID_EXPRESSIONS.has(input.expression)
        ? input.expression
        : 'smiling';
    const voiceName = resolveVoiceIdForProvider('gemini', input.voiceName);
    const voicePersona =
      VOICE_PERSONA_STYLES[voiceName] ?? VOICE_PERSONA_STYLES.Leda;
    const vocalStyle = `${voicePersona} ${EXPRESSION_VOCAL_STYLES[expression]} Keep this exact voice timbre consistent while expressing the emotion naturally in Brazilian Portuguese.`;

    let lastError: ProviderRequestError | null = null;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        const response = await ttsAi.models.generateContent({
          model: TTS_GEMINI_MODEL,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: cleanText,
                  speechMetadata: {
                    style: vocalStyle,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName,
                },
              },
            },
          },
        });

        const audioPart = response.candidates?.[0]?.content?.parts?.find(
          (part) => Boolean(part.inlineData?.data)
        );
        const audioBase64 = audioPart?.inlineData?.data;

        if (!audioBase64) {
          throw new ProviderRequestError(
            'O modelo de voz não retornou dados de áudio.',
            502,
            'EMPTY_TTS_AUDIO'
          );
        }

        return {
          audioBase64,
          mimeType: audioPart?.inlineData?.mimeType || 'audio/wav',
          model: TTS_GEMINI_MODEL,
          usage: extractGeminiUsage(response.usageMetadata) ?? {
            promptTokens: Math.max(1, Math.ceil(cleanText.length / 4)),
            completionTokens: 0,
            totalTokens: Math.max(1, Math.ceil(cleanText.length / 4)),
            estimated: true,
          },
        };
      } catch (err) {
        const classified = classifyGeminiError(err);
        lastError = classified;

        if (attempt < MAX_RETRIES && isRetryable(classified)) {
          await sleep(RETRY_BASE_DELAY_MS * Math.pow(2, attempt));
          continue;
        }
        throw classified;
      }
    }

    throw (
      lastError ??
      new ProviderRequestError('Erro inesperado ao gerar a voz da Mina.')
    );
  }
}
