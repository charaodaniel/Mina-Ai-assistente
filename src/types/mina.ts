export type AssistantMode = 'daily' | 'roleplay';

export type CharacterId = 'mina';

export type OutfitId =
  | 'delicate'
  | 'delicate-full'
  | 'delicate-concept'
  | 'futuristic'
  | 'futuristic-combat'
  | 'led-matrix';

export type OutfitVariationId = 'default' | 'relaxed' | 'stage';

export type AccessoryId = 'x-clips' | 'cherry-blossom' | 'holo-ribbon';

export type SkinId = 'base' | 'sakura-night' | 'cyber-violet' | 'tokyo-night';

export type RendererEngineId = '2d' | 'live2d' | '3d';

export type CharacterQuality = 'auto' | 'high' | 'eco';

export type CharacterScale = 'compact' | 'normal' | 'large';

export type CharacterPosition = 'left' | 'center' | 'right';

export type AnimationIntensity = 'subtle' | 'normal' | 'expressive';

export type ExpressionId =
  | 'normal'
  | 'happy'
  | 'excited'
  | 'smiling'
  | 'curious'
  | 'surprised'
  | 'shy'
  | 'thoughtful'
  | 'sad'
  | 'angry'
  | 'affectionate'
  | 'sleepy';

export type CharacterAnimationState =
  | 'idle'
  | 'talking'
  | 'thinking'
  | 'greeting'
  | 'reaction'
  | 'transition';

export type InteractionState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'error';

export type SystemEventName =
  | 'USER_MESSAGE_RECEIVED'
  | 'AI_RESPONSE_STARTED'
  | 'AI_RESPONSE_RECEIVED'
  | 'AI_RESPONSE_FINISHED'
  | 'AI_ERROR'
  | 'IDLE_TIMEOUT';

export type NavigationSection =
  | 'home'
  | 'chat'
  | 'appearance'
  | 'expressions'
  | 'personality'
  | 'memory'
  | 'activities'
  | 'history'
  | 'settings';

export type AIProviderId =
  | 'gemini'
  | 'nvidia'
  | 'groq'
  | 'openrouter'
  | 'free-llm';

export type PersonalityTemperament =
  | 'warm'
  | 'playful'
  | 'calm'
  | 'direct';

export type PersonalityFormality = 'casual' | 'balanced' | 'formal';

export type PersonalityConciseness = 'short' | 'natural' | 'detailed';

export interface PersonalityConfig {
  temperament: PersonalityTemperament;
  formality: PersonalityFormality;
  conciseness: PersonalityConciseness;
  userName: string;
  relationship: string;
  customInstructions: string;
}

export interface MemoryFact {
  id: string;
  text: string;
  source: 'manual' | 'auto';
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  mode: AssistantMode;
  expressionHint?: ExpressionId;
  error?: boolean;
}

export interface SavedConversationSession {
  id: string;
  title: string;
  mode: AssistantMode;
  messages: ChatMessage[];
  updatedAt: number;
}

export interface AppearanceSettings {
  outfitId: OutfitId;
  outfitVariationId: OutfitVariationId;
  accessories: AccessoryId[];
  skinId: SkinId;
  rendererEngine: RendererEngineId;
  framing: 'full' | 'portrait';
  characterScale: CharacterScale;
  characterPosition: CharacterPosition;
  animationIntensity: AnimationIntensity;
  ambientMotion: boolean;
  expressionOverride: ExpressionId | 'auto';
}

export type GeminiVoiceName =
  | 'Leda'
  | 'Laomedeia'
  | 'Aoede'
  | 'Despina'
  | 'Achernar'
  | 'Autonoe'
  | 'Vindemiatrix'
  | 'Sulafat'
  | 'Zephyr'
  | 'Kore'
  | 'Puck';

export type NvidiaVoiceName =
  | 'nvidia:aria'
  | 'nvidia:sofia'
  | 'nvidia:louise';

export type GroqVoiceName =
  | 'groq:hannah'
  | 'groq:diana'
  | 'groq:autumn'
  | 'groq:troy';

export type CustomOpenAIVoiceName =
  | 'free-llm:nova'
  | 'free-llm:shimmer'
  | 'free-llm:alloy';

export type LocalVoiceName =
  | 'local:F1'
  | 'local:F2'
  | 'local:F3'
  | 'local:F4'
  | 'local:F5';

export type VoiceName =
  | GeminiVoiceName
  | NvidiaVoiceName
  | GroqVoiceName
  | CustomOpenAIVoiceName
  | LocalVoiceName;

export type VoiceProviderId = 'local' | AIProviderId;

export type VoiceProviderPreference = 'auto' | VoiceProviderId;

export type SttMode = 'local-whisper' | 'browser' | 'cloud';

export interface VoiceOptionMeta {
  id: VoiceName;
  provider: VoiceProviderId;
  providerLabel: string;
  label: string;
  badge?: string;
  languageHint?: string;
  description: string;
  samplePhrase: string;
}

export interface AppSettings {
  activeCharacterId: CharacterId;
  activeProvider: AIProviderId;
  autoFallbackEnabled: boolean;
  modelId: string;
  streamingEnabled: boolean;
  autoSendVoice: boolean;
  sttMode: SttMode;
  wakeWordEnabled: boolean;
  voiceReplyEnabled: boolean;
  voiceProvider: VoiceProviderPreference;
  voiceName: VoiceName;
  voiceVolume: number;
  localVoiceFallbackEnabled: boolean;
  avoidBrowserNarrator: boolean;
  memoryEnabled: boolean;
  persistenceEnabled: boolean;
  selfVisionEnabled: boolean;
  dailyAutoLook: boolean;
  reducedMotion: boolean;
  characterQuality: CharacterQuality;
  personality: PersonalityConfig;
  mode: AssistantMode;
}

export interface VisualSnapshot {
  mimeType: 'image/jpeg' | 'image/png';
  data: string;
}

export interface ScreenPerceptionContext {
  activeSection: NavigationSection;
  sectionLabel: string;
  outfitId: OutfitId;
  outfitName: string;
  outfitDescription: string;
  outfitVariationId: OutfitVariationId;
  outfitVariationLabel: string;
  accessories: string[];
  skinId: SkinId;
  skinLabel: string;
  framing: 'full' | 'portrait';
  expression: ExpressionId;
  expressionLabel: string;
  localTimeLabel: string;
}

export interface AppearancePatch {
  outfitId?: OutfitId;
  outfitVariationId?: OutfitVariationId;
  skinId?: SkinId;
  framing?: 'full' | 'portrait';
}

export interface ChatRequestPayload {
  message: string;
  history: Array<{
    role: 'user' | 'assistant';
    content: string;
  }>;
  mode: AssistantMode;
  providerId?: AIProviderId;
  autoFallback?: boolean;
  modelId?: string;
  stream?: boolean;
  personality?: PersonalityConfig;
  memoryFacts?: string[];
  screenContext?: ScreenPerceptionContext;
  visualSnapshot?: VisualSnapshot;
}

export interface ChatStreamChunk {
  type: 'delta' | 'sentiment' | 'appearance' | 'provider' | 'done' | 'error';
  text?: string;
  expression?: ExpressionId;
  appearancePatch?: AppearancePatch;
  provider?: AIProviderId;
  providerLabel?: string;
  fallbackFrom?: AIProviderId;
  fallbackNotice?: string;
  model?: string;
  error?: string;
  code?: string;
}

export interface ProviderModelOption {
  id: string;
  label: string;
  description: string;
}

export interface ProviderStatusInfo {
  id: AIProviderId;
  label: string;
  description: string;
  configured: boolean;
  supportsTts: boolean;
  status: 'ready' | 'unconfigured' | 'cooldown';
  defaultModel: string;
  models: ProviderModelOption[];
  envHint?: string;
  cooldownRemainingMs?: number;
}

export interface ProviderHealthStatus {
  ok: boolean;
  provider: AIProviderId;
  configured: boolean;
  defaultModel: string;
  availableModels: ProviderModelOption[];
  providers: ProviderStatusInfo[];
}
