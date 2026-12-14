import type {
  AIProviderId,
  AlertCommand,
  AppearancePatch,
  AssistantMode,
  DeviceCommand,
  ExpressionId,
  GroundingSource,
  PersonalityConfig,
  ScreenPerceptionContext,
  SettingsCommand,
  TokenUsageSnapshot,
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
  webSearchEnabled?: boolean;
  localDateTime?: string;
  personality?: PersonalityConfig;
  memoryFacts?: string[];
  conversationRecallContext?: string;
  capabilitiesContext?: string;
  screenContext?: ScreenPerceptionContext;
  visualSnapshot?: VisualSnapshot;
  usageSummary?: string;
  signal?: AbortSignal;
}

export interface ProviderGenerateResult {
  text: string;
  model: string;
  expression?: ExpressionId;
  appearancePatch?: AppearancePatch;
  alertCommand?: AlertCommand;
  settingsCommand?: SettingsCommand;
  deviceCommand?: DeviceCommand;
  groundingSources?: GroundingSource[];
  searchQueries?: string[];
  usage?: TokenUsageSnapshot;
}

export interface ProviderTranscribeInput {
  audioBase64: string;
  mimeType: string;
}

export interface ProviderTranscribeResult {
  text: string;
  model: string;
  usage?: TokenUsageSnapshot;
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
  usage?: TokenUsageSnapshot;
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
    onAppearance?: (patch: AppearancePatch) => void,
    onAlert?: (alertCommand: AlertCommand) => void,
    onSettings?: (settingsCommand: SettingsCommand) => void,
    onGrounding?: (info: {
      groundingSources: GroundingSource[];
      searchQueries?: string[];
    }) => void,
    onDevice?: (deviceCommand: DeviceCommand) => void
  ): Promise<ProviderGenerateResult>;
  transcribeAudio?(
    input: ProviderTranscribeInput
  ): Promise<ProviderTranscribeResult>;
  synthesizeSpeech?(
    input: ProviderSynthesizeInput
  ): Promise<ProviderSynthesizeResult>;
}
