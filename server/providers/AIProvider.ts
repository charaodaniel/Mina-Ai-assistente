import type {
  AIProviderId,
  AppearancePatch,
  AssistantMode,
  ExpressionId,
  PersonalityConfig,
  ScreenPerceptionContext,
  VisualSnapshot,
} from '../../src/types/mina.ts';

export interface ProviderConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ProviderGenerateInput {
  message: string;
  history: ProviderConversationTurn[];
  mode: AssistantMode;
  modelId?: string;
  personality?: PersonalityConfig;
  memoryFacts?: string[];
  screenContext?: ScreenPerceptionContext;
  visualSnapshot?: VisualSnapshot;
  signal?: AbortSignal;
}

export interface ProviderGenerateResult {
  text: string;
  model: string;
  expression?: ExpressionId;
  appearancePatch?: AppearancePatch;
}

export interface ProviderTranscribeInput {
  audioBase64: string;
  mimeType: string;
}

export interface ProviderTranscribeResult {
  text: string;
  model: string;
}

export interface ProviderSynthesizeInput {
  text: string;
  expression?: ExpressionId;
  voiceName?: string;
}

export interface ProviderSynthesizeResult {
  audioBase64: string;
  mimeType: string;
  model: string;
}

/**
 * Camada abstrata de provedores de IA.
 * Permite adicionar novos provedores (ex.: NvidiaProvider, FreeLLMAPIProvider)
 * sem acoplar a interface ou as rotas HTTP a um SDK específico.
 */
export interface AIProvider {
  readonly id: AIProviderId;
  readonly displayName: string;
  isConfigured(): boolean;
  isTtsConfigured?(): boolean;
  generateReply(input: ProviderGenerateInput): Promise<ProviderGenerateResult>;
  streamReply(
    input: ProviderGenerateInput,
    onDelta: (chunkText: string) => void,
    onSentiment?: (expression: ExpressionId) => void,
    onAppearance?: (patch: AppearancePatch) => void
  ): Promise<ProviderGenerateResult>;
  transcribeAudio?(
    input: ProviderTranscribeInput
  ): Promise<ProviderTranscribeResult>;
  synthesizeSpeech?(
    input: ProviderSynthesizeInput
  ): Promise<ProviderSynthesizeResult>;
}
