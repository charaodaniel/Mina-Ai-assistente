import { VALID_VOICE_NAME_SET } from '../core/voiceCatalog';
import type {
  AppSettings,
  CharacterQuality,
  PersonalityConfig,
  SttMode,
  VoiceName,
  VoiceProviderPreference,
} from '../types/mina';

const SETTINGS_STORAGE_KEYS = {
  dock: 'mina.interface.dock',
  chat: 'mina.interface.chat',
  animations: 'mina.interface.animations',
  reducedMotion: 'mina.settings.reducedMotion',
  characterQuality: 'mina.settings.characterQuality',
  personality: 'mina.personality.v1',
} as const;

const LEGACY_SETTINGS_KEY = 'mina_settings_v1';
const FAST_MODEL_MIGRATION_KEY = 'mina.settings.fast_model_migrated_v1';
const STT_MODE_MIGRATION_KEY = 'mina.settings.stt_mode_v2';

function supportsBrowserSpeechRecognition(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

function getDefaultSttMode(): SttMode {
  return supportsBrowserSpeechRecognition() ? 'browser' : 'cloud';
}

export const DEFAULT_PERSONALITY: PersonalityConfig = {
  temperament: 'warm',
  formality: 'balanced',
  conciseness: 'natural',
  userName: '',
  relationship: 'Companheira virtual pessoal',
  customInstructions: '',
};

export const DEFAULT_RUNTIME_SETTINGS: AppSettings = {
  activeCharacterId: 'mina',
  activeProvider: 'gemini',
  autoFallbackEnabled: true,
  modelId: 'gemini-3.1-flash-lite',
  streamingEnabled: true,
  autoSendVoice: true,
  sttMode: getDefaultSttMode(),
  wakeWordEnabled: true,
  voiceReplyEnabled: true,
  voiceProvider: 'auto',
  voiceName: 'Leda',
  voiceVolume: 0.9,
  localVoiceFallbackEnabled: true,
  avoidBrowserNarrator: true,
  memoryEnabled: true,
  persistenceEnabled: true,
  selfVisionEnabled: true,
  dailyAutoLook: false,
  webSearchEnabled: true,
  reducedMotion:
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  characterQuality: 'auto',
  personality: DEFAULT_PERSONALITY,
  mode: 'daily',
};

function readKey(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeKey(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignorar falha de quota
  }
}

export function loadStoredSettings(): AppSettings {
  try {
    const legacyRaw = readKey(LEGACY_SETTINGS_KEY);
    const parsed = legacyRaw
      ? (JSON.parse(legacyRaw) as Partial<AppSettings>)
      : {};

    const reducedRaw = readKey(SETTINGS_STORAGE_KEYS.reducedMotion);
    const qualityRaw = readKey(SETTINGS_STORAGE_KEYS.characterQuality);
    const chatRaw = readKey(SETTINGS_STORAGE_KEYS.chat);
    const personalityRaw = readKey(SETTINGS_STORAGE_KEYS.personality);

    const parsedChat = chatRaw
      ? (JSON.parse(chatRaw) as Partial<AppSettings>)
      : {};
    const parsedPersonality = personalityRaw
      ? (JSON.parse(personalityRaw) as Partial<PersonalityConfig>)
      : (parsed.personality ?? {});

    const characterQuality: CharacterQuality =
      qualityRaw === 'eco' || qualityRaw === 'high' || qualityRaw === 'auto'
        ? qualityRaw
        : (parsed.characterQuality ?? 'auto');

    const rawVol =
      typeof parsedChat.voiceVolume === 'number'
        ? parsedChat.voiceVolume
        : parsed.voiceVolume;
    const voiceVolume =
      typeof rawVol === 'number' && Number.isFinite(rawVol)
        ? Math.max(0, Math.min(1, rawVol))
        : DEFAULT_RUNTIME_SETTINGS.voiceVolume;

    let resolvedModelId =
      typeof parsed.modelId === 'string' && parsed.modelId.trim()
        ? parsed.modelId.trim()
        : DEFAULT_RUNTIME_SETTINGS.modelId;

    if (readKey(FAST_MODEL_MIGRATION_KEY) !== '1') {
      if (resolvedModelId === 'gemini-4-hydrogen') {
        resolvedModelId = 'gemini-3.1-flash-lite';
      }
      writeKey(FAST_MODEL_MIGRATION_KEY, '1');
    }

    const validProvider =
      parsed.activeProvider === 'gemini' ||
      parsed.activeProvider === 'nvidia' ||
      parsed.activeProvider === 'groq' ||
      parsed.activeProvider === 'openrouter' ||
      parsed.activeProvider === 'free-llm'
        ? parsed.activeProvider
        : DEFAULT_RUNTIME_SETTINGS.activeProvider;

    const validVoiceProvider: VoiceProviderPreference =
      parsed.voiceProvider === 'auto' ||
      parsed.voiceProvider === 'local' ||
      parsed.voiceProvider === 'gemini' ||
      parsed.voiceProvider === 'nvidia' ||
      parsed.voiceProvider === 'groq' ||
      parsed.voiceProvider === 'openrouter' ||
      parsed.voiceProvider === 'free-llm'
        ? parsed.voiceProvider
        : DEFAULT_RUNTIME_SETTINGS.voiceProvider;

    let validSttMode: SttMode =
      parsed.sttMode === 'local-whisper' ||
      parsed.sttMode === 'browser' ||
      parsed.sttMode === 'cloud'
        ? parsed.sttMode
        : DEFAULT_RUNTIME_SETTINGS.sttMode;

    if (readKey(STT_MODE_MIGRATION_KEY) !== '1') {
      if (validSttMode === 'local-whisper') {
        validSttMode = getDefaultSttMode();
      }
      writeKey(STT_MODE_MIGRATION_KEY, '1');
    }

    const rawVoiceName = parsedChat.voiceName ?? parsed.voiceName;

    return {
      activeCharacterId: 'mina',
      activeProvider: validProvider,
      autoFallbackEnabled:
        typeof parsed.autoFallbackEnabled === 'boolean'
          ? parsed.autoFallbackEnabled
          : DEFAULT_RUNTIME_SETTINGS.autoFallbackEnabled,
      modelId: resolvedModelId,
      streamingEnabled:
        typeof parsedChat.streamingEnabled === 'boolean'
          ? parsedChat.streamingEnabled
          : (parsed.streamingEnabled ??
            DEFAULT_RUNTIME_SETTINGS.streamingEnabled),
      autoSendVoice:
        typeof parsed.autoSendVoice === 'boolean'
          ? parsed.autoSendVoice
          : DEFAULT_RUNTIME_SETTINGS.autoSendVoice,
      sttMode: validSttMode,
      wakeWordEnabled:
        typeof parsed.wakeWordEnabled === 'boolean'
          ? parsed.wakeWordEnabled
          : DEFAULT_RUNTIME_SETTINGS.wakeWordEnabled,
      voiceReplyEnabled:
        typeof parsed.voiceReplyEnabled === 'boolean'
          ? parsed.voiceReplyEnabled
          : DEFAULT_RUNTIME_SETTINGS.voiceReplyEnabled,
      voiceProvider: validVoiceProvider,
      voiceName:
        typeof rawVoiceName === 'string' &&
        VALID_VOICE_NAME_SET.has(rawVoiceName as VoiceName)
          ? (rawVoiceName as VoiceName)
          : DEFAULT_RUNTIME_SETTINGS.voiceName,
      voiceVolume,
      localVoiceFallbackEnabled:
        typeof parsed.localVoiceFallbackEnabled === 'boolean'
          ? parsed.localVoiceFallbackEnabled
          : DEFAULT_RUNTIME_SETTINGS.localVoiceFallbackEnabled,
      avoidBrowserNarrator:
        typeof parsed.avoidBrowserNarrator === 'boolean'
          ? parsed.avoidBrowserNarrator
          : DEFAULT_RUNTIME_SETTINGS.avoidBrowserNarrator,
      memoryEnabled:
        typeof parsed.memoryEnabled === 'boolean'
          ? parsed.memoryEnabled
          : DEFAULT_RUNTIME_SETTINGS.memoryEnabled,
      persistenceEnabled:
        typeof parsed.persistenceEnabled === 'boolean'
          ? parsed.persistenceEnabled
          : DEFAULT_RUNTIME_SETTINGS.persistenceEnabled,
      selfVisionEnabled:
        typeof parsed.selfVisionEnabled === 'boolean'
          ? parsed.selfVisionEnabled
          : DEFAULT_RUNTIME_SETTINGS.selfVisionEnabled,
      dailyAutoLook:
        typeof parsed.dailyAutoLook === 'boolean'
          ? parsed.dailyAutoLook
          : DEFAULT_RUNTIME_SETTINGS.dailyAutoLook,
      webSearchEnabled:
        typeof parsed.webSearchEnabled === 'boolean'
          ? parsed.webSearchEnabled
          : DEFAULT_RUNTIME_SETTINGS.webSearchEnabled,
      reducedMotion:
        reducedRaw === 'true'
          ? true
          : reducedRaw === 'false'
            ? false
            : (parsed.reducedMotion ?? DEFAULT_RUNTIME_SETTINGS.reducedMotion),
      characterQuality,
      personality: {
        temperament:
          parsedPersonality.temperament === 'playful' ||
          parsedPersonality.temperament === 'calm' ||
          parsedPersonality.temperament === 'direct' ||
          parsedPersonality.temperament === 'warm'
            ? parsedPersonality.temperament
            : DEFAULT_PERSONALITY.temperament,
        formality:
          parsedPersonality.formality === 'casual' ||
          parsedPersonality.formality === 'formal' ||
          parsedPersonality.formality === 'balanced'
            ? parsedPersonality.formality
            : DEFAULT_PERSONALITY.formality,
        conciseness:
          parsedPersonality.conciseness === 'short' ||
          parsedPersonality.conciseness === 'detailed' ||
          parsedPersonality.conciseness === 'natural'
            ? parsedPersonality.conciseness
            : DEFAULT_PERSONALITY.conciseness,
        userName:
          typeof parsedPersonality.userName === 'string'
            ? parsedPersonality.userName
            : DEFAULT_PERSONALITY.userName,
        relationship:
          typeof parsedPersonality.relationship === 'string'
            ? parsedPersonality.relationship
            : DEFAULT_PERSONALITY.relationship,
        customInstructions:
          typeof parsedPersonality.customInstructions === 'string'
            ? parsedPersonality.customInstructions
            : DEFAULT_PERSONALITY.customInstructions,
      },
      mode: 'daily',
    };
  } catch {
    return DEFAULT_RUNTIME_SETTINGS;
  }
}

export function saveStoredSettings(settings: AppSettings): void {
  writeKey(
    SETTINGS_STORAGE_KEYS.reducedMotion,
    String(settings.reducedMotion)
  );
  writeKey(SETTINGS_STORAGE_KEYS.characterQuality, settings.characterQuality);
  writeKey(
    SETTINGS_STORAGE_KEYS.personality,
    JSON.stringify(settings.personality)
  );
  writeKey(
    SETTINGS_STORAGE_KEYS.chat,
    JSON.stringify({
      streamingEnabled: settings.streamingEnabled,
      autoSendVoice: settings.autoSendVoice,
      voiceReplyEnabled: settings.voiceReplyEnabled,
      voiceName: settings.voiceName,
      voiceVolume: settings.voiceVolume,
    })
  );
  writeKey(LEGACY_SETTINGS_KEY, JSON.stringify(settings));
}

export function saveDockState(section: string): void {
  writeKey(SETTINGS_STORAGE_KEYS.dock, section);
}

export function loadDockState(): string | null {
  return readKey(SETTINGS_STORAGE_KEYS.dock);
}

export function saveInterfaceAnimationsEnabled(enabled: boolean): void {
  writeKey(SETTINGS_STORAGE_KEYS.animations, String(enabled));
}

const HOME_CHAT_MINIMIZED_KEY = 'mina.interface.home_chat_minimized_v1';

export function loadHomeChatMinimized(): boolean {
  return readKey(HOME_CHAT_MINIMIZED_KEY) === 'true';
}

export function saveHomeChatMinimized(minimized: boolean): void {
  writeKey(HOME_CHAT_MINIMIZED_KEY, String(minimized));
}

