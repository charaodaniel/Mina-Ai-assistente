import { GoogleGenAI, ThinkingLevel, type Content } from '@google/genai';
import {
  resolveGeminiModelId,
  resolveVoiceIdForProvider,
  TRANSCRIBE_GEMINI_MODEL,
  TTS_GEMINI_MODEL,
} from '../config/models.ts';
import { getSystemInstructionForMode } from '../prompts/minaPersona.ts';
import {
  extractAndStripTags,
  StreamingTagFilter,
  VALID_EXPRESSIONS,
} from './tagParser.ts';
import type {
  AppearancePatch,
  ExpressionId,
  OutfitId,
  OutfitVariationId,
  SkinId,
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
  Leda: 'Youthful, light, sweet-voiced 19-year-old Brazilian woman with bright natural cadence.',
  Laomedeia: 'Lively, upbeat, cheerful 19-year-old Brazilian woman with sparkling youthful energy.',
  Aoede: 'Breezy, relaxed, expressive young Brazilian woman in her early twenties.',
  Despina: 'Soft, smooth, gentle young Brazilian woman with a sweet and calming tone.',
  Achernar: 'Delicate, tender, soft-spoken young Brazilian woman with warm closeness.',
  Autonoe: 'Bright, smiling, clear young Brazilian woman with optimistic intonation.',
  Vindemiatrix: 'Gentle, serene, thoughtful young Brazilian woman with delicate delivery.',
  Sulafat: 'Warm, friendly, affectionate young Brazilian woman speaking naturally.',
  Zephyr: 'Light, airy, youthful Brazilian woman with expressive inflection.',
  Kore: 'Clear, balanced young Brazilian woman speaking smoothly.',
  Puck: 'Playful, spontaneous, energetic young person speaking Brazilian Portuguese.',
};

const EXPRESSION_VOCAL_STYLES: Record<ExpressionId, string> = {
  normal:
    'Warm, natural, friendly youthful tone speaking Brazilian Portuguese smoothly and casually.',
  happy:
    'Bright, cheerful, genuinely happy youthful smile in the voice speaking Brazilian Portuguese.',
  excited:
    'Vibrant, bubbly, genuinely excited and sparkling youthful voice speaking Brazilian Portuguese.',
  smiling:
    'Gentle, affectionate, welcoming youthful voice with a soft smile speaking Brazilian Portuguese.',
  curious:
    'Inquisitive, attentive, lively youthful voice speaking Brazilian Portuguese with curious inflection.',
  surprised:
    'Expressive, genuinely surprised and animated youthful voice speaking Brazilian Portuguese.',
  shy:
    'Soft-spoken, bashful, sweet and slightly shy youthful voice speaking Brazilian Portuguese.',
  thoughtful:
    'Calm, reflective, gentle youthful voice speaking Brazilian Portuguese thoughtfully.',
  sleepy:
    'Soft, relaxed, cozy late-night gentle youthful voice speaking Brazilian Portuguese slowly.',
  sad:
    'Empathetic, tender, slightly melancholic and comforting youthful voice speaking Brazilian Portuguese.',
  angry:
    'Slightly pouting, candid yet sweet youthful voice speaking Brazilian Portuguese.',
  affectionate:
    'Very tender, caring, fond and reassuring youthful voice speaking Brazilian Portuguese warmly.',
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
    const systemInstruction = getSystemInstructionForMode(
      input.mode,
      input.personality,
      input.memoryFacts,
      input.screenContext,
      Boolean(input.visualSnapshot?.data)
    );
    const contents = formatHistoryToContents(
      input.history,
      input.message,
      input.visualSnapshot
    );

    let lastError: ProviderRequestError | null = null;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        const thinkingConfig = buildThinkingConfig(model);
        const response = await ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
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

        return {
          text,
          model,
          expression: parsed.expression,
          appearancePatch: parsed.appearancePatch,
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
      new ProviderRequestError('Erro inesperado ao consultar o Gemini.')
    );
  }

  async streamReply(
    input: ProviderGenerateInput,
    onDelta: (chunkText: string) => void,
    onSentiment?: (expression: ExpressionId) => void,
    onAppearance?: (patch: AppearancePatch) => void
  ): Promise<ProviderGenerateResult> {
    const { ai } = ensureClients();
    const model = resolveGeminiModelId(input.modelId);
    const systemInstruction = getSystemInstructionForMode(
      input.mode,
      input.personality,
      input.memoryFacts,
      input.screenContext,
      Boolean(input.visualSnapshot?.data)
    );
    const contents = formatHistoryToContents(
      input.history,
      input.message,
      input.visualSnapshot
    );

    let lastError: ProviderRequestError | null = null;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      let emittedAnyChunk = false;
      let resolvedExpression: ExpressionId | undefined;
      let resolvedAppearance: AppearancePatch | undefined;
      let fullCleanText = '';
      const tagFilter = new StreamingTagFilter();

      try {
        const thinkingConfig = buildThinkingConfig(model);
        const stream = await ai.models.generateContentStream({
          model,
          contents,
          config: {
            systemInstruction,
            ...(thinkingConfig ? { thinkingConfig } : {}),
            abortSignal: input.signal,
          },
        });

        for await (const chunk of stream) {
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
      .replace(/\[\[mood:[a-z]+\]\]/gi, '')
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
    const vocalStyle = `${voicePersona} ${EXPRESSION_VOCAL_STYLES[expression]}`;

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
