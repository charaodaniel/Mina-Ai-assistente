import type {
  AIProviderId,
  AlertCommand,
  AppearancePatch,
  DeviceCommand,
  ExpressionId,
  GroundingSource,
  ProviderHealthStatus,
  ProviderStatusInfo,
  SettingsCommand,
} from '../../src/types/mina.ts';
import {
  AVAILABLE_GEMINI_MODELS,
  DEFAULT_GEMINI_MODEL,
  getDefaultModelForProvider,
  getModelsForProvider,
  inferTtsProviderFromVoice,
  resolveModelForProvider,
  resolveVoiceIdForProvider,
} from '../config/models.ts';
import type {
  AIProvider,
  ProviderGenerateInput,
  ProviderGenerateResult,
  ProviderSynthesizeInput,
  ProviderSynthesizeResult,
  ProviderTranscribeInput,
  ProviderTranscribeResult,
} from './AIProvider.ts';
import { GeminiProvider, ProviderRequestError } from './GeminiProvider.ts';
import {
  createFreeLLMProvider,
  createGroqProvider,
  createNvidiaProvider,
  createOpenRouterProvider,
} from './OpenAICompatibleProvider.ts';

interface ProviderMetadata {
  description: string;
  envHint?: string;
}

const PROVIDER_METADATA: Record<AIProviderId, ProviderMetadata> = {
  gemini: {
    description:
      'Provedor principal com streaming, visão de tela, voz e transcrição.',
    envHint: 'GEMINI_API_KEY',
  },
  nvidia: {
    description:
      'Modelos hospedados na infraestrutura NVIDIA NIM (Llama 3.3, Nemotron, Qwen).',
    envHint: 'NVIDIA_API_KEY',
  },
  groq: {
    description:
      'Inferência ultrarrápida com cota gratuita (Llama 3.3 / 3.1).',
    envHint: 'GROQ_API_KEY',
  },
  openrouter: {
    description:
      'Acesso a modelos gratuitos (:free) via OpenRouter.',
    envHint: 'OPENROUTER_API_KEY',
  },
  'free-llm': {
    description:
      'Endpoint gratuito compatível com OpenAI ativo para uso direto ou contingência.',
    envHint: 'FREE_LLM_BASE_URL (opcional)',
  },
};

const FAILOVER_ORDER: AIProviderId[] = [
  'gemini',
  'nvidia',
  'groq',
  'openrouter',
  'free-llm',
];

const DEFAULT_COOLDOWN_MS = 60_000;
const AUTH_COOLDOWN_MS = 180_000;

export interface FailoverExecutionResult {
  result: ProviderGenerateResult;
  usedProvider: AIProviderId;
  usedProviderLabel: string;
  fallbackFrom?: AIProviderId;
  fallbackNotice?: string;
}

export interface FailoverSpeechResult {
  result: ProviderSynthesizeResult;
  usedProvider: AIProviderId;
  usedProviderLabel: string;
  fallbackFrom?: AIProviderId;
  fallbackNotice?: string;
}

export interface FailoverTranscribeResult {
  result: ProviderTranscribeResult;
  usedProvider: AIProviderId;
  usedProviderLabel: string;
}

export class ProviderManager {
  readonly gemini = new GeminiProvider();
  private readonly providers: Map<AIProviderId, AIProvider>;
  private readonly cooldownUntil = new Map<AIProviderId, number>();
  private readonly ttsCooldownUntil = new Map<AIProviderId, number>();

  constructor() {
    this.providers = new Map<AIProviderId, AIProvider>([
      ['gemini', this.gemini],
      ['nvidia', createNvidiaProvider()],
      ['groq', createGroqProvider()],
      ['openrouter', createOpenRouterProvider()],
      ['free-llm', createFreeLLMProvider()],
    ]);
  }

  getProvider(id: AIProviderId): AIProvider {
    return this.providers.get(id) ?? this.gemini;
  }

  private isInCooldown(id: AIProviderId): boolean {
    const until = this.cooldownUntil.get(id);
    if (!until) return false;
    if (Date.now() >= until) {
      this.cooldownUntil.delete(id);
      return false;
    }
    return true;
  }

  private getCooldownRemainingMs(id: AIProviderId): number {
    const until = this.cooldownUntil.get(id);
    if (!until) return 0;
    const rem = until - Date.now();
    if (rem <= 0) {
      this.cooldownUntil.delete(id);
      return 0;
    }
    return rem;
  }

  private markCooldown(id: AIProviderId, err: ProviderRequestError): void {
    if (err.code === 'ABORTED') return;
    const duration =
      err.code === 'API_KEY_INVALID' || err.code === 'MISSING_API_KEY'
        ? AUTH_COOLDOWN_MS
        : DEFAULT_COOLDOWN_MS;
    this.cooldownUntil.set(id, Date.now() + duration);
  }

  private clearCooldown(id: AIProviderId): void {
    this.cooldownUntil.delete(id);
  }

  resetCooldowns(): void {
    this.cooldownUntil.clear();
    this.ttsCooldownUntil.clear();
  }

  private isTtsInCooldown(id: AIProviderId): boolean {
    const until = this.ttsCooldownUntil.get(id);
    if (!until) return false;
    if (Date.now() >= until) {
      this.ttsCooldownUntil.delete(id);
      return false;
    }
    return true;
  }

  private markTtsCooldown(id: AIProviderId, err: ProviderRequestError): void {
    if (err.code === 'ABORTED' || err.code === 'EMPTY_TTS_TEXT') return;
    const duration =
      err.code === 'API_KEY_INVALID' || err.code === 'MISSING_API_KEY'
        ? AUTH_COOLDOWN_MS
        : DEFAULT_COOLDOWN_MS;
    this.ttsCooldownUntil.set(id, Date.now() + duration);
  }

  getHealthStatus(): ProviderHealthStatus {
    const providerStatuses: ProviderStatusInfo[] = FAILOVER_ORDER.map((id) => {
      const provider = this.getProvider(id);
      const configured = provider.isConfigured();
      const supportsTts = Boolean(
        provider.isTtsConfigured?.() && provider.synthesizeSpeech
      );
      const cooldownRemainingMs = this.getCooldownRemainingMs(id);
      const meta = PROVIDER_METADATA[id];

      let status: ProviderStatusInfo['status'] = 'unconfigured';
      if (configured) {
        status = cooldownRemainingMs > 0 ? 'cooldown' : 'ready';
      }

      return {
        id,
        label: provider.displayName,
        description: meta.description,
        configured,
        supportsTts,
        status,
        defaultModel: getDefaultModelForProvider(id),
        models: getModelsForProvider(id),
        envHint: meta.envHint,
        ...(cooldownRemainingMs > 0 ? { cooldownRemainingMs } : {}),
      };
    });

    const anyConfigured = providerStatuses.some((p) => p.configured);

    return {
      ok: true,
      provider: 'gemini',
      configured: anyConfigured,
      defaultModel: DEFAULT_GEMINI_MODEL,
      availableModels: AVAILABLE_GEMINI_MODELS,
      providers: providerStatuses,
    };
  }

  private buildCandidateChain(
    requestedId: AIProviderId,
    autoFallback: boolean
  ): AIProviderId[] {
    const primary = this.providers.has(requestedId) ? requestedId : 'gemini';
    if (!autoFallback) {
      return [primary];
    }

    const others = FAILOVER_ORDER.filter((id) => id !== primary).filter((id) =>
      this.getProvider(id).isConfigured()
    );

    const readyOthers = others.filter((id) => !this.isInCooldown(id));
    const cooldownOthers = others.filter((id) => this.isInCooldown(id));

    return [primary, ...readyOthers, ...cooldownOthers];
  }

  async generateWithFailover(
    requestedId: AIProviderId,
    autoFallback: boolean,
    input: ProviderGenerateInput
  ): Promise<FailoverExecutionResult> {
    const candidates = this.buildCandidateChain(requestedId, autoFallback);
    const primaryProvider = this.getProvider(candidates[0]);
    let lastError: ProviderRequestError | null = null;

    for (let i = 0; i < candidates.length; i += 1) {
      const candidateId = candidates[i];
      const provider = this.getProvider(candidateId);

      if (!provider.isConfigured()) {
        if (!autoFallback || i === candidates.length - 1) {
          throw new ProviderRequestError(
            `${provider.displayName} não está configurado no servidor.`,
            503,
            'MISSING_API_KEY'
          );
        }
        continue;
      }

      const resolvedModel = resolveModelForProvider(candidateId, input.modelId);
      try {
        const result = await provider.generateReply({
          ...input,
          modelId: resolvedModel,
        });
        this.clearCooldown(candidateId);
        const isFallback = candidateId !== candidates[0];
        return {
          result,
          usedProvider: candidateId,
          usedProviderLabel: provider.displayName,
          ...(isFallback
            ? {
                fallbackFrom: candidates[0],
                fallbackNotice: `${primaryProvider.displayName} indisponível no momento — alternado automaticamente para ${provider.displayName}.`,
              }
            : {}),
        };
      } catch (err) {
        if (input.signal?.aborted) {
          throw err;
        }
        const classified =
          err instanceof ProviderRequestError
            ? err
            : new ProviderRequestError(
                `Falha em ${provider.displayName}.`,
                503,
                'UPSTREAM_UNAVAILABLE'
              );
        this.markCooldown(candidateId, classified);
        lastError = classified;

        if (!autoFallback || i === candidates.length - 1) {
          throw classified;
        }
      }
    }

    throw (
      lastError ??
      new ProviderRequestError(
        'Nenhum provedor de IA disponível respondeu no momento.',
        503,
        'ALL_PROVIDERS_UNAVAILABLE'
      )
    );
  }

  async streamWithFailover(
    requestedId: AIProviderId,
    autoFallback: boolean,
    input: ProviderGenerateInput,
    callbacks: {
      onProviderSelected: (info: {
        provider: AIProviderId;
        providerLabel: string;
        fallbackFrom?: AIProviderId;
        fallbackNotice?: string;
      }) => void;
      onDelta: (chunkText: string) => void;
      onSentiment?: (expression: ExpressionId) => void;
      onAppearance?: (patch: AppearancePatch) => void;
      onAlert?: (alertCommand: AlertCommand) => void;
      onSettings?: (settingsCommand: SettingsCommand) => void;
      onGrounding?: (info: {
        groundingSources: GroundingSource[];
        searchQueries?: string[];
      }) => void;
      onDevice?: (deviceCommand: DeviceCommand) => void;
    }
  ): Promise<FailoverExecutionResult> {
    const candidates = this.buildCandidateChain(requestedId, autoFallback);
    const primaryProvider = this.getProvider(candidates[0]);
    let lastError: ProviderRequestError | null = null;

    for (let i = 0; i < candidates.length; i += 1) {
      const candidateId = candidates[i];
      const provider = this.getProvider(candidateId);

      if (!provider.isConfigured()) {
        if (!autoFallback || i === candidates.length - 1) {
          throw new ProviderRequestError(
            `${provider.displayName} não está configurado no servidor.`,
            503,
            'MISSING_API_KEY'
          );
        }
        continue;
      }

      const isFallback = candidateId !== candidates[0];
      const fallbackNotice = isFallback
        ? `${primaryProvider.displayName} indisponível no momento — alternado automaticamente para ${provider.displayName}.`
        : undefined;

      const resolvedModel = resolveModelForProvider(candidateId, input.modelId);
      let emittedChunkThisAttempt = false;
      let announcedProvider = false;

      const ensureAnnounced = () => {
        if (!announcedProvider) {
          announcedProvider = true;
          callbacks.onProviderSelected({
            provider: candidateId,
            providerLabel: provider.displayName,
            ...(isFallback ? { fallbackFrom: candidates[0], fallbackNotice } : {}),
          });
        }
      };

      try {
        const result = await provider.streamReply(
          {
            ...input,
            modelId: resolvedModel,
          },
          (chunkText) => {
            ensureAnnounced();
            emittedChunkThisAttempt = true;
            callbacks.onDelta(chunkText);
          },
          (expr) => {
            ensureAnnounced();
            callbacks.onSentiment?.(expr);
          },
          (patch) => {
            ensureAnnounced();
            callbacks.onAppearance?.(patch);
          },
          (alertCmd) => {
            ensureAnnounced();
            callbacks.onAlert?.(alertCmd);
          },
          (settingsCmd) => {
            ensureAnnounced();
            callbacks.onSettings?.(settingsCmd);
          },
          (groundingInfo) => {
            ensureAnnounced();
            callbacks.onGrounding?.(groundingInfo);
          },
          (deviceCmd) => {
            ensureAnnounced();
            callbacks.onDevice?.(deviceCmd);
          }
        );

        ensureAnnounced();
        this.clearCooldown(candidateId);

        return {
          result,
          usedProvider: candidateId,
          usedProviderLabel: provider.displayName,
          ...(isFallback
            ? { fallbackFrom: candidates[0], fallbackNotice }
            : {}),
        };
      } catch (err) {
        if (input.signal?.aborted) {
          throw err;
        }
        const classified =
          err instanceof ProviderRequestError
            ? err
            : new ProviderRequestError(
                `Falha em ${provider.displayName}.`,
                503,
                'UPSTREAM_UNAVAILABLE'
              );
        this.markCooldown(candidateId, classified);
        lastError = classified;

        const hasEmittedPartial =
          emittedChunkThisAttempt ||
          Boolean(
            (err as { emittedAnyChunk?: boolean } | null)?.emittedAnyChunk
          );

        if (hasEmittedPartial || !autoFallback || i === candidates.length - 1) {
          throw classified;
        }
      }
    }

    throw (
      lastError ??
      new ProviderRequestError(
        'Nenhum provedor de IA disponível respondeu no momento.',
        503,
        'ALL_PROVIDERS_UNAVAILABLE'
      )
    );
  }

  private buildTtsCandidateChain(
    requestedProviderId: AIProviderId | undefined,
    voiceName: string | undefined,
    autoFallback: boolean
  ): AIProviderId[] {
    const inferred = inferTtsProviderFromVoice(voiceName);
    const primary: AIProviderId =
      requestedProviderId && this.providers.has(requestedProviderId)
        ? requestedProviderId
        : inferred;

    if (!autoFallback) {
      return [primary];
    }

    const ttsOrder: AIProviderId[] = [];
    const seen = new Set<AIProviderId>();
    const addIfEligible = (id: AIProviderId) => {
      if (seen.has(id)) return;
      const p = this.getProvider(id);
      if (p.synthesizeSpeech && p.isTtsConfigured?.()) {
        seen.add(id);
        ttsOrder.push(id);
      }
    };

    // Primeiro o provedor solicitado e o provedor nativo da voz escolhida
    seen.add(primary);
    ttsOrder.push(primary);
    addIfEligible(inferred);

    const others = FAILOVER_ORDER.filter((id) => !seen.has(id)).filter((id) => {
      if (id === 'groq' && primary !== 'groq' && inferred !== 'groq') {
        return false;
      }
      const p = this.getProvider(id);
      return Boolean(p.synthesizeSpeech && p.isTtsConfigured?.());
    });

    for (const id of others.filter((id) => !this.isTtsInCooldown(id))) {
      seen.add(id);
      ttsOrder.push(id);
    }
    for (const id of others.filter((id) => this.isTtsInCooldown(id))) {
      seen.add(id);
      ttsOrder.push(id);
    }

    return ttsOrder;
  }

  async synthesizeSpeechWithFailover(
    requestedProviderId: AIProviderId | undefined,
    autoFallback: boolean,
    input: ProviderSynthesizeInput
  ): Promise<FailoverSpeechResult> {
    const candidates = this.buildTtsCandidateChain(
      requestedProviderId,
      input.voiceName,
      autoFallback
    );
    const primaryProvider = this.getProvider(candidates[0]);
    let lastError: ProviderRequestError | null = null;

    for (let i = 0; i < candidates.length; i += 1) {
      const candidateId = candidates[i];
      const provider = this.getProvider(candidateId);

      if (!provider.synthesizeSpeech || !provider.isTtsConfigured?.()) {
        const missingErr = new ProviderRequestError(
          `Síntese de voz em ${provider.displayName} não está configurada no servidor.`,
          503,
          'TTS_UNAVAILABLE'
        );
        lastError = missingErr;
        if (!autoFallback || i === candidates.length - 1) {
          throw missingErr;
        }
        continue;
      }

      try {
        const result = await provider.synthesizeSpeech({
          ...input,
          voiceName: resolveVoiceIdForProvider(candidateId, input.voiceName),
        });
        this.ttsCooldownUntil.delete(candidateId);
        const isFallback = candidateId !== candidates[0];
        return {
          result,
          usedProvider: candidateId,
          usedProviderLabel: provider.displayName,
          ...(isFallback
            ? {
                fallbackFrom: candidates[0],
                fallbackNotice: `Voz em ${primaryProvider.displayName} indisponível — alternada para ${provider.displayName}.`,
              }
            : {}),
        };
      } catch (err) {
        const classified =
          err instanceof ProviderRequestError
            ? err
            : new ProviderRequestError(
                `Falha ao sintetizar voz em ${provider.displayName}.`,
                503,
                'TTS_ERROR'
              );
        this.markTtsCooldown(candidateId, classified);
        lastError = classified;

        if (
          classified.code === 'EMPTY_TTS_TEXT' ||
          !autoFallback ||
          i === candidates.length - 1
        ) {
          throw classified;
        }
      }
    }

    throw (
      lastError ??
      new ProviderRequestError(
        'Nenhum provedor de voz configurado respondeu no momento.',
        503,
        'TTS_UNAVAILABLE'
      )
    );
  }

  async transcribeWithFailover(
    requestedProviderId: AIProviderId | undefined,
    autoFallback: boolean,
    input: ProviderTranscribeInput
  ): Promise<FailoverTranscribeResult> {
    const sttPriority: AIProviderId[] = ['groq', 'gemini'];
    const ordered: AIProviderId[] = [];
    const seen = new Set<AIProviderId>();

    if (requestedProviderId && this.providers.has(requestedProviderId)) {
      const requested = this.getProvider(requestedProviderId);
      if (requested.transcribeAudio && requested.isConfigured()) {
        seen.add(requestedProviderId);
        ordered.push(requestedProviderId);
      }
    }

    if (autoFallback || ordered.length === 0) {
      for (const id of sttPriority) {
        if (seen.has(id)) continue;
        const p = this.getProvider(id);
        if (p.transcribeAudio && p.isConfigured()) {
          seen.add(id);
          ordered.push(id);
        }
      }
    }

    if (ordered.length === 0) {
      ordered.push('gemini');
    }

    let lastError: ProviderRequestError | null = null;
    for (let i = 0; i < ordered.length; i += 1) {
      const candidateId = ordered[i];
      const provider = this.getProvider(candidateId);
      if (!provider.transcribeAudio || !provider.isConfigured()) {
        const missingErr = new ProviderRequestError(
          `Transcrição via ${provider.displayName} não está configurada no servidor.`,
          503,
          'STT_UNAVAILABLE'
        );
        lastError = missingErr;
        if (!autoFallback || i === ordered.length - 1) {
          throw missingErr;
        }
        continue;
      }

      try {
        const result = await provider.transcribeAudio(input);
        return {
          result,
          usedProvider: candidateId,
          usedProviderLabel: provider.displayName,
        };
      } catch (err) {
        const classified =
          err instanceof ProviderRequestError
            ? err
            : new ProviderRequestError(
                `Falha ao transcrever em ${provider.displayName}.`,
                503,
                'STT_ERROR'
              );
        lastError = classified;
        if (!autoFallback || i === ordered.length - 1) {
          throw classified;
        }
      }
    }

    throw (
      lastError ??
      new ProviderRequestError(
        'Nenhum provedor de transcrição disponível no momento.',
        503,
        'STT_UNAVAILABLE'
      )
    );
  }
}
