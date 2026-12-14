import type {
  AIProviderId,
  AlertCommand,
  AppearancePatch,
  ChatRequestPayload,
  ChatStreamChunk,
  DeviceCommand,
  ExpressionId,
  GroundingSource,
  ProviderHealthStatus,
  SettingsCommand,
  TokenUsageSnapshot,
} from '../types/mina';

export interface ProviderResolvedInfo {
  provider: AIProviderId;
  providerLabel?: string;
  fallbackFrom?: AIProviderId;
  fallbackNotice?: string;
}

export interface SendChatCallbacks {
  onDelta?: (chunkText: string) => void;
  onSentiment?: (expression: ExpressionId) => void;
  onAppearance?: (patch: AppearancePatch) => void;
  onAlert?: (alertCommand: AlertCommand) => void;
  onSettings?: (settingsCommand: SettingsCommand) => void;
  onDevice?: (deviceCommand: DeviceCommand) => void;
  onGrounding?: (info: {
    groundingSources: GroundingSource[];
    searchQueries?: string[];
  }) => void;
  onProviderResolved?: (info: ProviderResolvedInfo) => void;
  signal?: AbortSignal;
}

export interface SendChatResult {
  text: string;
  model?: string;
  expression?: ExpressionId;
  appearancePatch?: AppearancePatch;
  alertCommand?: AlertCommand;
  settingsCommand?: SettingsCommand;
  deviceCommand?: DeviceCommand;
  groundingSources?: GroundingSource[];
  searchQueries?: string[];
  provider?: AIProviderId;
  providerLabel?: string;
  fallbackFrom?: AIProviderId;
  fallbackNotice?: string;
  usage?: TokenUsageSnapshot;
}

export interface SynthesizeSpeechOptions {
  ttsProviderId?: AIProviderId;
  autoFallback?: boolean;
  signal?: AbortSignal;
}

export interface SynthesizeSpeechResult {
  audioBase64: string;
  mimeType: string;
  model?: string;
  provider?: AIProviderId;
  providerLabel?: string;
  fallbackFrom?: AIProviderId;
  fallbackNotice?: string;
  usage?: TokenUsageSnapshot;
}

export interface ClientAIProvider {
  readonly id: AIProviderId;
  readonly label: string;
  readonly available: boolean;
  sendMessage(
    payload: ChatRequestPayload,
    callbacks?: SendChatCallbacks
  ): Promise<SendChatResult>;
  transcribeAudio?(
    audioBase64: string,
    mimeType: string,
    options?: { autoFallback?: boolean }
  ): Promise<{
    text: string;
    model?: string;
    provider?: AIProviderId;
    providerLabel?: string;
    usage?: TokenUsageSnapshot;
  }>;
  synthesizeSpeech?(
    text: string,
    expression?: ExpressionId,
    voiceName?: string,
    options?: SynthesizeSpeechOptions | AbortSignal
  ): Promise<SynthesizeSpeechResult>;
}

export interface ProviderDescriptor {
  id: AIProviderId;
  label: string;
  description: string;
  available: boolean;
  badgeText?: string;
}

export const REGISTERED_PROVIDERS: ProviderDescriptor[] = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    description:
      'Provedor principal com streaming, visão de tela, voz e transcrição.',
    available: true,
  },
  {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    description:
      'Modelos hospedados na infraestrutura NVIDIA NIM (Llama 3.3, Nemotron, Qwen).',
    available: true,
  },
  {
    id: 'groq',
    label: 'Groq (Free Tier)',
    description:
      'Inferência ultrarrápida com cota gratuita compatível com OpenAI.',
    available: true,
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (Free)',
    description:
      'Acesso a modelos gratuitos (:free) e roteamento comunitário.',
    available: true,
  },
  {
    id: 'free-llm',
    label: 'Free LLM API',
    description:
      'Endpoint gratuito compatível com OpenAI pronto para uso e contingência.',
    available: true,
  },
];

class UnifiedBackendClientProvider implements ClientAIProvider {
  readonly id: AIProviderId;
  readonly label: string;
  readonly available = true;

  constructor(id: AIProviderId, label: string) {
    this.id = id;
    this.label = label;
  }

  async sendMessage(
    payload: ChatRequestPayload,
    callbacks?: SendChatCallbacks
  ): Promise<SendChatResult> {
    const wantsStream = payload.stream !== false;
    const requestPayload: ChatRequestPayload = {
      ...payload,
      providerId: payload.providerId ?? this.id,
    };

    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestPayload),
      signal: callbacks?.signal,
    });

    const contentType = response.headers.get('content-type') || '';

    if (!response.ok) {
      let message = `Erro HTTP ${response.status} ao conversar com a Mina.`;
      try {
        const errData = (await response.json()) as { error?: string };
        if (errData.error) {
          message = errData.error;
        }
      } catch {
        // Fallback para mensagem padrão
      }
      throw new Error(message);
    }

    if (!wantsStream || !contentType.includes('text/event-stream')) {
      const data = (await response.json()) as {
        text?: string;
        model?: string;
        expression?: ExpressionId;
        appearancePatch?: AppearancePatch;
        alertCommand?: AlertCommand;
        settingsCommand?: SettingsCommand;
        deviceCommand?: DeviceCommand;
        groundingSources?: GroundingSource[];
        searchQueries?: string[];
        provider?: AIProviderId;
        providerLabel?: string;
        fallbackFrom?: AIProviderId;
        fallbackNotice?: string;
        usage?: TokenUsageSnapshot;
        error?: string;
      };
      if (data.error) {
        throw new Error(data.error);
      }
      if (data.provider) {
        callbacks?.onProviderResolved?.({
          provider: data.provider,
          providerLabel: data.providerLabel,
          fallbackFrom: data.fallbackFrom,
          fallbackNotice: data.fallbackNotice,
        });
      }
      if (data.expression) {
        callbacks?.onSentiment?.(data.expression);
      }
      if (data.appearancePatch) {
        callbacks?.onAppearance?.(data.appearancePatch);
      }
      if (data.alertCommand) {
        callbacks?.onAlert?.(data.alertCommand);
      }
      if (data.settingsCommand) {
        callbacks?.onSettings?.(data.settingsCommand);
      }
      if (data.deviceCommand) {
        callbacks?.onDevice?.(data.deviceCommand);
      }
      if (data.groundingSources && data.groundingSources.length > 0) {
        callbacks?.onGrounding?.({
          groundingSources: data.groundingSources,
          searchQueries: data.searchQueries,
        });
      }
      return {
        text: data.text ?? '',
        model: data.model,
        expression: data.expression,
        appearancePatch: data.appearancePatch,
        alertCommand: data.alertCommand,
        settingsCommand: data.settingsCommand,
        deviceCommand: data.deviceCommand,
        groundingSources: data.groundingSources,
        searchQueries: data.searchQueries,
        provider: data.provider,
        providerLabel: data.providerLabel,
        fallbackFrom: data.fallbackFrom,
        fallbackNotice: data.fallbackNotice,
        usage: data.usage,
      };
    }

    if (!response.body) {
      throw new Error(
        'O navegador não recebeu o fluxo de resposta do servidor.'
      );
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let accumulated = '';
    let resolvedModel: string | undefined;
    let resolvedExpression: ExpressionId | undefined;
    let resolvedAppearance: AppearancePatch | undefined;
    let resolvedAlert: AlertCommand | undefined;
    let resolvedSettings: SettingsCommand | undefined;
    let resolvedDevice: DeviceCommand | undefined;
    let resolvedGroundingSources: GroundingSource[] | undefined;
    let resolvedSearchQueries: string[] | undefined;
    let resolvedProvider: AIProviderId | undefined;
    let resolvedProviderLabel: string | undefined;
    let resolvedFallbackFrom: AIProviderId | undefined;
    let resolvedFallbackNotice: string | undefined;
    let resolvedUsage: TokenUsageSnapshot | undefined;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split('\n\n');
      buffer = events.pop() ?? '';

      for (const rawEvent of events) {
        const lines = rawEvent.split('\n');
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const jsonStr = line.slice(6).trim();
          if (!jsonStr) continue;

          let parsed: ChatStreamChunk;
          try {
            parsed = JSON.parse(jsonStr) as ChatStreamChunk;
          } catch {
            continue;
          }

          if (parsed.type === 'provider' && parsed.provider) {
            resolvedProvider = parsed.provider;
            resolvedProviderLabel = parsed.providerLabel;
            resolvedFallbackFrom = parsed.fallbackFrom;
            resolvedFallbackNotice = parsed.fallbackNotice;
            callbacks?.onProviderResolved?.({
              provider: parsed.provider,
              providerLabel: parsed.providerLabel,
              fallbackFrom: parsed.fallbackFrom,
              fallbackNotice: parsed.fallbackNotice,
            });
          } else if (parsed.type === 'sentiment' && parsed.expression) {
            resolvedExpression = parsed.expression;
            callbacks?.onSentiment?.(parsed.expression);
          } else if (parsed.type === 'appearance' && parsed.appearancePatch) {
            resolvedAppearance = parsed.appearancePatch;
            callbacks?.onAppearance?.(parsed.appearancePatch);
          } else if (parsed.type === 'alert' && parsed.alertCommand) {
            resolvedAlert = parsed.alertCommand;
            callbacks?.onAlert?.(parsed.alertCommand);
          } else if (parsed.type === 'settings' && parsed.settingsCommand) {
            resolvedSettings = parsed.settingsCommand;
            callbacks?.onSettings?.(parsed.settingsCommand);
          } else if (parsed.type === 'device' && parsed.deviceCommand) {
            resolvedDevice = parsed.deviceCommand;
            callbacks?.onDevice?.(parsed.deviceCommand);
          } else if (parsed.type === 'grounding' && parsed.groundingSources) {
            resolvedGroundingSources = parsed.groundingSources;
            resolvedSearchQueries = parsed.searchQueries;
            callbacks?.onGrounding?.({
              groundingSources: parsed.groundingSources,
              searchQueries: parsed.searchQueries,
            });
          } else if (parsed.type === 'delta' && parsed.text) {
            accumulated += parsed.text;
            callbacks?.onDelta?.(parsed.text);
          } else if (parsed.type === 'done') {
            resolvedModel = parsed.model;
            if (parsed.provider) resolvedProvider = parsed.provider;
            if (parsed.providerLabel) resolvedProviderLabel = parsed.providerLabel;
            if (parsed.fallbackFrom) resolvedFallbackFrom = parsed.fallbackFrom;
            if (parsed.fallbackNotice) resolvedFallbackNotice = parsed.fallbackNotice;
            if (parsed.expression) {
              resolvedExpression = parsed.expression;
            }
            if (parsed.appearancePatch) {
              resolvedAppearance = parsed.appearancePatch;
            }
            if (parsed.alertCommand) {
              resolvedAlert = parsed.alertCommand;
            }
            if (parsed.settingsCommand) {
              resolvedSettings = parsed.settingsCommand;
            }
            if (parsed.deviceCommand) {
              resolvedDevice = parsed.deviceCommand;
            }
            if (parsed.groundingSources && parsed.groundingSources.length > 0) {
              resolvedGroundingSources = parsed.groundingSources;
            }
            if (parsed.searchQueries && parsed.searchQueries.length > 0) {
              resolvedSearchQueries = parsed.searchQueries;
            }
            if (parsed.usage) {
              resolvedUsage = parsed.usage;
            }
          } else if (parsed.type === 'error') {
            throw new Error(
              parsed.error || 'Ocorreu um erro durante a resposta da Mina.'
            );
          }
        }
      }
    }

    return {
      text: accumulated.trim(),
      model: resolvedModel,
      expression: resolvedExpression,
      appearancePatch: resolvedAppearance,
      alertCommand: resolvedAlert,
      settingsCommand: resolvedSettings,
      deviceCommand: resolvedDevice,
      groundingSources: resolvedGroundingSources,
      searchQueries: resolvedSearchQueries,
      provider: resolvedProvider,
      providerLabel: resolvedProviderLabel,
      fallbackFrom: resolvedFallbackFrom,
      fallbackNotice: resolvedFallbackNotice,
      usage: resolvedUsage,
    };
  }

  async transcribeAudio(
    audioBase64: string,
    mimeType: string,
    options?: { autoFallback?: boolean }
  ): Promise<{
    text: string;
    model?: string;
    provider?: AIProviderId;
    providerLabel?: string;
    usage?: TokenUsageSnapshot;
  }> {
    const response = await fetch('/api/transcribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        audioBase64,
        mimeType,
        providerId: this.id,
        autoFallback: options?.autoFallback !== false,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      text?: string;
      model?: string;
      provider?: AIProviderId;
      providerLabel?: string;
      usage?: TokenUsageSnapshot;
      error?: string;
    };

    if (!response.ok) {
      throw new Error(
        data.error || `Erro HTTP ${response.status} ao transcrever sua fala.`
      );
    }

    return {
      text: (data.text ?? '').trim(),
      model: data.model,
      provider: data.provider,
      providerLabel: data.providerLabel,
      usage: data.usage,
    };
  }

  async synthesizeSpeech(
    text: string,
    expression?: ExpressionId,
    voiceName?: string,
    options?: SynthesizeSpeechOptions | AbortSignal
  ): Promise<SynthesizeSpeechResult> {
    const isSignal =
      options &&
      typeof options === 'object' &&
      'aborted' in options;
    const signal = isSignal
      ? (options as AbortSignal)
      : (options as SynthesizeSpeechOptions | undefined)?.signal;
    const ttsProviderId = isSignal
      ? undefined
      : (options as SynthesizeSpeechOptions | undefined)?.ttsProviderId;
    const autoFallback = isSignal
      ? true
      : ((options as SynthesizeSpeechOptions | undefined)?.autoFallback ?? true);

    const response = await fetch('/api/speak', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text,
        expression,
        voiceName,
        providerId: ttsProviderId ?? this.id,
        autoFallback,
      }),
      signal,
    });

    const data = (await response.json().catch(() => ({}))) as {
      audioBase64?: string;
      mimeType?: string;
      model?: string;
      provider?: AIProviderId;
      providerLabel?: string;
      fallbackFrom?: AIProviderId;
      fallbackNotice?: string;
      usage?: TokenUsageSnapshot;
      error?: string;
    };

    if (!response.ok || !data.audioBase64) {
      throw new Error(
        data.error || `Erro HTTP ${response.status} ao gerar a voz da Mina.`
      );
    }

    return {
      audioBase64: data.audioBase64,
      mimeType: data.mimeType || 'audio/wav',
      model: data.model,
      provider: data.provider,
      providerLabel: data.providerLabel,
      fallbackFrom: data.fallbackFrom,
      fallbackNotice: data.fallbackNotice,
      usage: data.usage,
    };
  }
}

export async function fetchProviderHealth(): Promise<ProviderHealthStatus> {
  const response = await fetch('/api/health');
  if (!response.ok) {
    throw new Error('Não foi possível verificar o estado do servidor.');
  }
  return (await response.json()) as ProviderHealthStatus;
}

export async function resetProviderCooldowns(): Promise<ProviderHealthStatus> {
  const response = await fetch('/api/health/reset', {
    method: 'POST',
  });
  if (!response.ok) {
    throw new Error('Não foi possível retestar os provedores.');
  }
  return (await response.json()) as ProviderHealthStatus;
}

const providerClients = new Map<AIProviderId, ClientAIProvider>(
  REGISTERED_PROVIDERS.map((p) => [
    p.id,
    new UnifiedBackendClientProvider(p.id, p.label),
  ])
);

export function getClientProvider(providerId: AIProviderId): ClientAIProvider {
  return (
    providerClients.get(providerId) ?? providerClients.get('gemini')!
  );
}
