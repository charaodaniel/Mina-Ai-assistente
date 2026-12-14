export type AssistantMode = 'daily' | 'roleplay';

export type CharacterId = 'mina';

export type OutfitId =
  | 'trabalho'
  | 'dia-a-dia'
  | 'noite'
  | 'dormir'
  | 'delicate'
  | 'delicate-full'
  | 'delicate-concept'
  | 'futuristic'
  | 'led-matrix';

export type OutfitVariationId = 'default' | 'relaxed' | 'stage';

export type AccessoryId = 'x-clips' | 'cherry-blossom' | 'holo-ribbon';

export type SkinId =
  | 'quarto'
  | 'escritorio'
  | 'sala'
  | 'cozinha'
  | 'varanda'
  | 'cidade'
  | 'tokyo-night'
  | 'base'
  | 'sakura-night'
  | 'cyber-violet';

export type TimeLightingMode =
  | 'auto'
  | 'morning'
  | 'afternoon'
  | 'night'
  | 'late-night';

export type RendererEngineId = '2d' | 'live2d' | '3d';

export type CharacterQuality = 'auto' | 'high' | 'eco';

export type CharacterScale = 'compact' | 'normal' | 'large';

export type CharacterPosition = 'left' | 'center' | 'right';

export type AnimationIntensity = 'subtle' | 'normal' | 'expressive';

export type PoseMode = 'auto' | 'standard' | 'moment';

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

export type IdleBodyState =
  | 'relaxed-stance'
  | 'look-around'
  | 'weight-shift-step'
  | 'deep-stretch'
  | 'curious-lean'
  | 'playful-tap'
  | 'calm-rest';

export type ListeningMicroState =
  | 'attentive-focus'
  | 'curious-head-tilt'
  | 'soft-nod'
  | 'empathetic-lean'
  | 'thoughtful-pause'
  | 'warm-reassure';

export type TouchRegion =
  | 'empty'
  | 'hair'
  | 'face'
  | 'head'
  | 'shoulders'
  | 'body'
  | 'other'
  | 'ui';

export type InteractiveUiContext =
  | 'outfit'
  | 'voice'
  | 'mic'
  | 'code'
  | 'appearance'
  | 'expressions'
  | 'personality'
  | 'memory'
  | 'activities'
  | 'history'
  | 'usage'
  | 'settings'
  | 'chat'
  | 'general';

export interface TouchImpulse {
  id: number;
  region: TouchRegion;
  u: number;
  v: number;
  clientX: number;
  clientY: number;
  timestamp: number;
}

export interface SpontaneousReaction {
  id: string;
  region: TouchRegion;
  expression: ExpressionId;
  animation: CharacterAnimationState;
  text: string;
  timestamp: number;
  durationMs: number;
  streakCount: number;
}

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
  | 'code'
  | 'appearance'
  | 'expressions'
  | 'personality'
  | 'memory'
  | 'activities'
  | 'history'
  | 'usage'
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

export interface GroundingSource {
  title: string;
  uri: string;
}

export type DeviceAppId =
  | 'spotify'
  | 'ytmusic'
  | 'youtube'
  | 'morpheus'
  | 'custom';

export type DeviceActionKind =
  | 'open_media'
  | 'system_volume'
  | 'open_app'
  | 'run_automation';

export type DeviceVolumeOperation = 'up' | 'down' | 'mute' | 'unmute' | 'set';

export interface DeviceCommand {
  action: DeviceActionKind;
  app?: DeviceAppId;
  appLabel?: string;
  query?: string;
  volumeOp?: DeviceVolumeOperation;
  volumePercent?: number;
  automationName?: string;
}

export type PhoneBridgeMode =
  | 'none'
  | 'macrodroid'
  | 'tasker'
  | 'ios-shortcuts'
  | 'custom-webhook';

export interface PhoneBridgeConfig {
  mode: PhoneBridgeMode;
  webhookUrl: string;
  webhookMethod: 'GET' | 'POST';
  shortcutName: string;
  morpheusUriOrPackage: string;
  autoLaunchLinks: boolean;
}

export type DeviceActionStatus =
  | 'launched'
  | 'ready_to_tap'
  | 'webhook_sent'
  | 'needs_bridge'
  | 'error';

export interface DeviceActionRecord {
  command: DeviceCommand;
  status: DeviceActionStatus;
  title: string;
  subtitle: string;
  primaryUrl?: string;
  primaryLabel?: string;
  fallbackUrl?: string;
  fallbackLabel?: string;
  bridgeUsed?: PhoneBridgeMode;
  executedAt: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  mode: AssistantMode;
  expressionHint?: ExpressionId;
  groundingSources?: GroundingSource[];
  searchQueries?: string[];
  deviceAction?: DeviceActionRecord;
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
  lightingMode?: TimeLightingMode;
  rendererEngine: RendererEngineId;
  framing: 'full' | 'portrait';
  characterScale: CharacterScale;
  characterPosition: CharacterPosition;
  animationIntensity: AnimationIntensity;
  ambientMotion: boolean;
  walkAnimationEnabled?: boolean;
  expressionOverride: ExpressionId | 'auto';
  poseMode?: PoseMode;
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
  webSearchEnabled: boolean;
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

export type UsageCategory = 'chat' | 'voice' | 'transcription';

export type UsageSourceId = AIProviderId | 'local' | 'browser';

export interface TokenUsageSnapshot {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimated?: boolean;
}

export interface ApiUsageEntry {
  id: string;
  timestamp: number;
  category: UsageCategory;
  provider: UsageSourceId;
  providerLabel: string;
  model?: string;
  apiRequests: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimated?: boolean;
  detail?: string;
}

export type UsageAlertMetric = 'tokens' | 'requests';

export type UsageAlertScope = 'session' | 'allTime';

export interface UsageBudgetConfig {
  enabled: boolean;
  metric: UsageAlertMetric;
  scope: UsageAlertScope;
  limit: number;
  thresholdPercent: number;
  browserNotificationsEnabled: boolean;
  speakAlertsEnabled: boolean;
}

export interface AlertCommand {
  notify?: 'usage' | 'custom';
  title?: string;
  message?: string;
  enabled?: boolean;
  percent?: number;
  limit?: number;
  metric?: UsageAlertMetric;
  scope?: UsageAlertScope;
}

export interface SettingsCommand {
  voiceReplyEnabled?: boolean;
  voiceMode?: 'local' | 'cloud';
  voiceName?: VoiceName;
  voiceVolume?: number;
  localVoiceFallbackEnabled?: boolean;
  avoidBrowserNarrator?: boolean;
  autoSendVoice?: boolean;
  wakeWordEnabled?: boolean;
  sttMode?: SttMode;
  memoryEnabled?: boolean;
  persistenceEnabled?: boolean;
  selfVisionEnabled?: boolean;
  dailyAutoLook?: boolean;
  webSearchEnabled?: boolean;
  streamingEnabled?: boolean;
  autoFallbackEnabled?: boolean;
  activeProvider?: AIProviderId;
  characterQuality?: CharacterQuality;
  reducedMotion?: boolean;
  ambientMotion?: boolean;
  walkAnimationEnabled?: boolean;
  lightingMode?: TimeLightingMode;
  poseMode?: PoseMode;
  temperament?: PersonalityTemperament;
  formality?: PersonalityFormality;
  conciseness?: PersonalityConciseness;
  openSection?: NavigationSection;
}

export interface MinaNotification {
  id: string;
  title: string;
  body: string;
  category: 'usage' | 'alert' | 'info';
  severity: 'info' | 'warning';
  timestamp: number;
  read: boolean;
  percentage?: number;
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
  webSearchEnabled?: boolean;
  localDateTime?: string;
  personality?: PersonalityConfig;
  memoryFacts?: string[];
  conversationRecallContext?: string;
  capabilitiesContext?: string;
  screenContext?: ScreenPerceptionContext;
  visualSnapshot?: VisualSnapshot;
  usageSummary?: string;
}

export interface ChatStreamChunk {
  type:
    | 'delta'
    | 'sentiment'
    | 'appearance'
    | 'alert'
    | 'settings'
    | 'device'
    | 'grounding'
    | 'provider'
    | 'done'
    | 'error';
  text?: string;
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
  model?: string;
  usage?: TokenUsageSnapshot;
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
