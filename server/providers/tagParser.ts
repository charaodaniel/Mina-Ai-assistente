import type {
  AIProviderId,
  AlertCommand,
  AppearancePatch,
  CharacterQuality,
  DeviceActionKind,
  DeviceAppId,
  DeviceCommand,
  DeviceVolumeOperation,
  ExpressionId,
  NavigationSection,
  OutfitId,
  OutfitVariationId,
  PersonalityConciseness,
  PersonalityFormality,
  PersonalityTemperament,
  PoseMode,
  SettingsCommand,
  SkinId,
  SttMode,
  TimeLightingMode,
  VoiceName,
} from '../../src/types/mina.ts';

export const VALID_EXPRESSIONS = new Set<ExpressionId>([
  'normal',
  'happy',
  'excited',
  'smiling',
  'curious',
  'surprised',
  'shy',
  'thoughtful',
  'sad',
  'angry',
  'affectionate',
  'sleepy',
]);

const VALID_OUTFITS = new Set<OutfitId>([
  'trabalho',
  'dia-a-dia',
  'noite',
  'dormir',
  'delicate',
  'delicate-full',
  'futuristic',
  'delicate-concept',
  'led-matrix',
]);

const VALID_SKINS = new Set<SkinId>([
  'quarto',
  'escritorio',
  'sala',
  'cozinha',
  'varanda',
  'cidade',
  'tokyo-night',
  'base',
  'sakura-night',
  'cyber-violet',
]);

const VALID_VARIATIONS = new Set<OutfitVariationId>([
  'default',
  'relaxed',
  'stage',
]);

const VALID_STT_MODES = new Set<SttMode>(['browser', 'cloud', 'local-whisper']);
const VALID_PROVIDERS = new Set<AIProviderId>([
  'gemini',
  'nvidia',
  'groq',
  'openrouter',
  'free-llm',
]);
const VALID_QUALITIES = new Set<CharacterQuality>(['auto', 'high', 'eco']);
const VALID_LIGHTING = new Set<TimeLightingMode>([
  'auto',
  'morning',
  'afternoon',
  'night',
  'late-night',
]);
const VALID_POSES = new Set<PoseMode>(['auto', 'standard', 'moment']);
const VALID_TEMPERAMENTS = new Set<PersonalityTemperament>([
  'warm',
  'playful',
  'calm',
  'direct',
]);
const VALID_FORMALITIES = new Set<PersonalityFormality>([
  'casual',
  'balanced',
  'formal',
]);
const VALID_CONCISENESS = new Set<PersonalityConciseness>([
  'short',
  'natural',
  'detailed',
]);
const VALID_SECTIONS = new Set<NavigationSection>([
  'home',
  'chat',
  'code',
  'appearance',
  'expressions',
  'personality',
  'memory',
  'activities',
  'history',
  'usage',
  'settings',
]);

const CANONICAL_VOICE_MAP = new Map<string, VoiceName>(
  (
    [
      'Leda',
      'Laomedeia',
      'Aoede',
      'Despina',
      'Achernar',
      'Autonoe',
      'Vindemiatrix',
      'Sulafat',
      'Zephyr',
      'Kore',
      'Puck',
      'nvidia:aria',
      'nvidia:sofia',
      'nvidia:louise',
      'groq:hannah',
      'groq:diana',
      'groq:autumn',
      'groq:troy',
      'free-llm:nova',
      'free-llm:shimmer',
      'free-llm:alloy',
      'local:F1',
      'local:F2',
      'local:F3',
      'local:F4',
      'local:F5',
    ] as VoiceName[]
  ).map((v) => [v.toLowerCase(), v])
);

function parseBoolFlag(raw: string): boolean | undefined {
  const lower = raw.trim().toLowerCase();
  if (['true', '1', 'on', 'sim', 'yes', 'ativado', 'ativo'].includes(lower)) {
    return true;
  }
  if (
    ['false', '0', 'off', 'nao', 'não', 'no', 'desativado', 'inativo'].includes(
      lower
    )
  ) {
    return false;
  }
  return undefined;
}

export function parseLookSpec(spec: string): AppearancePatch | undefined {
  const patch: AppearancePatch = {};
  for (const part of spec.split(/[;,]/)) {
    const [rawKey, rawVal] = part.split('=').map((s) => s.trim().toLowerCase());
    if (!rawKey || !rawVal) continue;
    if (rawKey === 'outfit' && VALID_OUTFITS.has(rawVal as OutfitId)) {
      patch.outfitId = rawVal as OutfitId;
    } else if (rawKey === 'skin' && VALID_SKINS.has(rawVal as SkinId)) {
      patch.skinId = rawVal as SkinId;
    } else if (
      rawKey === 'variation' &&
      VALID_VARIATIONS.has(rawVal as OutfitVariationId)
    ) {
      patch.outfitVariationId = rawVal as OutfitVariationId;
    } else if (
      rawKey === 'framing' &&
      (rawVal === 'full' || rawVal === 'portrait')
    ) {
      patch.framing = rawVal;
    }
  }
  return Object.keys(patch).length > 0 ? patch : undefined;
}

export function parseAlertSpec(spec: string): AlertCommand | undefined {
  const cmd: AlertCommand = {};
  for (const part of spec.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const rawKey = part.slice(0, eqIdx).trim().toLowerCase();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!rawKey || !rawVal) continue;
    const lowerVal = rawVal.toLowerCase();

    if (rawKey === 'notify' && (lowerVal === 'usage' || lowerVal === 'custom')) {
      cmd.notify = lowerVal;
    } else if (rawKey === 'title') {
      cmd.title = rawVal.slice(0, 80);
    } else if (rawKey === 'message' || rawKey === 'body') {
      cmd.message = rawVal.slice(0, 200);
    } else if (rawKey === 'enabled') {
      cmd.enabled = lowerVal !== 'false' && lowerVal !== '0';
    } else if (rawKey === 'percent' || rawKey === 'threshold') {
      const n = Number(lowerVal.replace('%', ''));
      if (Number.isFinite(n) && n >= 10 && n <= 100) {
        cmd.percent = Math.round(n);
      }
    } else if (rawKey === 'limit') {
      const n = Number(lowerVal.replace(/[^0-9]/g, ''));
      if (Number.isFinite(n) && n >= 1) {
        cmd.limit = Math.round(n);
      }
    } else if (
      rawKey === 'metric' &&
      (lowerVal === 'tokens' || lowerVal === 'requests')
    ) {
      cmd.metric = lowerVal;
    } else if (
      rawKey === 'scope' &&
      (lowerVal === 'session' || lowerVal === 'alltime')
    ) {
      cmd.scope = lowerVal === 'alltime' ? 'allTime' : 'session';
    }
  }
  return Object.keys(cmd).length > 0 ? cmd : undefined;
}

export function parseSettingsSpec(spec: string): SettingsCommand | undefined {
  const cmd: SettingsCommand = {};
  for (const part of spec.split(/[;,]/)) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const rawKey = part.slice(0, eqIdx).trim().toLowerCase();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!rawKey || !rawVal) continue;
    const lowerVal = rawVal.toLowerCase();
    const boolVal = parseBoolFlag(lowerVal);

    if (
      (rawKey === 'voicereply' ||
        rawKey === 'voicereplyenabled' ||
        rawKey === 'voice') &&
      boolVal !== undefined
    ) {
      cmd.voiceReplyEnabled = boolVal;
    } else if (
      rawKey === 'voicemode' &&
      (lowerVal === 'local' || lowerVal === 'cloud')
    ) {
      cmd.voiceMode = lowerVal;
    } else if (rawKey === 'voicename') {
      const canonical = CANONICAL_VOICE_MAP.get(lowerVal);
      if (canonical) cmd.voiceName = canonical;
    } else if (rawKey === 'voicevolume' || rawKey === 'volume') {
      const n = Number(lowerVal.replace('%', ''));
      if (Number.isFinite(n) && n >= 0) {
        const normalized = n > 1 ? n / 100 : n;
        cmd.voiceVolume = Math.max(0, Math.min(1, Number(normalized.toFixed(2))));
      }
    } else if (
      (rawKey === 'localvoicefallback' ||
        rawKey === 'localvoicefallbackenabled') &&
      boolVal !== undefined
    ) {
      cmd.localVoiceFallbackEnabled = boolVal;
    } else if (
      (rawKey === 'avoidbrowsernarrator' || rawKey === 'blocknarrator') &&
      boolVal !== undefined
    ) {
      cmd.avoidBrowserNarrator = boolVal;
    } else if (
      (rawKey === 'autosendvoice' || rawKey === 'autosend') &&
      boolVal !== undefined
    ) {
      cmd.autoSendVoice = boolVal;
    } else if (
      (rawKey === 'wakeword' || rawKey === 'wakewordenabled') &&
      boolVal !== undefined
    ) {
      cmd.wakeWordEnabled = boolVal;
    } else if (rawKey === 'sttmode' && VALID_STT_MODES.has(lowerVal as SttMode)) {
      cmd.sttMode = lowerVal as SttMode;
    } else if (
      (rawKey === 'memory' || rawKey === 'memoryenabled') &&
      boolVal !== undefined
    ) {
      cmd.memoryEnabled = boolVal;
    } else if (
      (rawKey === 'persistence' || rawKey === 'persistenceenabled') &&
      boolVal !== undefined
    ) {
      cmd.persistenceEnabled = boolVal;
    } else if (
      (rawKey === 'selfvision' || rawKey === 'selfvisionenabled') &&
      boolVal !== undefined
    ) {
      cmd.selfVisionEnabled = boolVal;
    } else if (
      (rawKey === 'dailyautolook' || rawKey === 'dailylook') &&
      boolVal !== undefined
    ) {
      cmd.dailyAutoLook = boolVal;
    } else if (
      (rawKey === 'websearch' ||
        rawKey === 'websearchenabled' ||
        rawKey === 'googlesearch' ||
        rawKey === 'search') &&
      boolVal !== undefined
    ) {
      cmd.webSearchEnabled = boolVal;
    } else if (
      (rawKey === 'streaming' || rawKey === 'streamingenabled') &&
      boolVal !== undefined
    ) {
      cmd.streamingEnabled = boolVal;
    } else if (
      (rawKey === 'autofallback' ||
        rawKey === 'autofallbackenabled' ||
        rawKey === 'failover') &&
      boolVal !== undefined
    ) {
      cmd.autoFallbackEnabled = boolVal;
    } else if (
      (rawKey === 'provider' || rawKey === 'activeprovider') &&
      VALID_PROVIDERS.has(lowerVal as AIProviderId)
    ) {
      cmd.activeProvider = lowerVal as AIProviderId;
    } else if (
      (rawKey === 'quality' || rawKey === 'characterquality') &&
      VALID_QUALITIES.has(lowerVal as CharacterQuality)
    ) {
      cmd.characterQuality = lowerVal as CharacterQuality;
    } else if (
      (rawKey === 'reducedmotion' || rawKey === 'reducemotion') &&
      boolVal !== undefined
    ) {
      cmd.reducedMotion = boolVal;
    } else if (
      (rawKey === 'ambientmotion' || rawKey === 'particles') &&
      boolVal !== undefined
    ) {
      cmd.ambientMotion = boolVal;
    } else if (
      (rawKey === 'lighting' || rawKey === 'lightingmode') &&
      VALID_LIGHTING.has(lowerVal as TimeLightingMode)
    ) {
      cmd.lightingMode = lowerVal as TimeLightingMode;
    } else if (
      (rawKey === 'pose' || rawKey === 'posemode') &&
      VALID_POSES.has(lowerVal as PoseMode)
    ) {
      cmd.poseMode = lowerVal as PoseMode;
    } else if (
      rawKey === 'temperament' &&
      VALID_TEMPERAMENTS.has(lowerVal as PersonalityTemperament)
    ) {
      cmd.temperament = lowerVal as PersonalityTemperament;
    } else if (
      rawKey === 'formality' &&
      VALID_FORMALITIES.has(lowerVal as PersonalityFormality)
    ) {
      cmd.formality = lowerVal as PersonalityFormality;
    } else if (
      rawKey === 'conciseness' &&
      VALID_CONCISENESS.has(lowerVal as PersonalityConciseness)
    ) {
      cmd.conciseness = lowerVal as PersonalityConciseness;
    } else if (
      (rawKey === 'open' || rawKey === 'opensection' || rawKey === 'section') &&
      VALID_SECTIONS.has(lowerVal as NavigationSection)
    ) {
      cmd.openSection = lowerVal as NavigationSection;
    }
  }
  return Object.keys(cmd).length > 0 ? cmd : undefined;
}

const VALID_DEVICE_ACTIONS = new Set<DeviceActionKind>([
  'open_media',
  'system_volume',
  'open_app',
  'run_automation',
]);

const VALID_DEVICE_APPS = new Set<DeviceAppId>([
  'spotify',
  'ytmusic',
  'youtube',
  'morpheus',
  'custom',
]);

function normalizeDeviceApp(raw: string): DeviceAppId {
  const norm = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
  if (norm === 'spotify') return 'spotify';
  if (
    norm === 'ytmusic' ||
    norm === 'youtubemusic' ||
    norm === 'yt-music' ||
    norm === 'youtube_music'
  ) {
    return 'ytmusic';
  }
  if (norm === 'youtube' || norm === 'yt') return 'youtube';
  if (
    norm === 'morpheus' ||
    norm === 'morpheusyt' ||
    norm === 'morpheus-yt' ||
    norm === 'morpheus_yt'
  ) {
    return 'morpheus';
  }
  return VALID_DEVICE_APPS.has(norm as DeviceAppId)
    ? (norm as DeviceAppId)
    : 'custom';
}

export function parseDeviceSpec(spec: string): DeviceCommand | undefined {
  let action: DeviceActionKind | undefined;
  let app: DeviceAppId | undefined;
  let appLabel: string | undefined;
  let query: string | undefined;
  let volumeOp: DeviceVolumeOperation | undefined;
  let volumePercent: number | undefined;
  let automationName: string | undefined;

  for (const part of spec.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const rawKey = part.slice(0, eqIdx).trim().toLowerCase();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!rawKey || !rawVal) continue;
    const lowerVal = rawVal.toLowerCase();

    if (
      rawKey === 'action' &&
      VALID_DEVICE_ACTIONS.has(lowerVal as DeviceActionKind)
    ) {
      action = lowerVal as DeviceActionKind;
    } else if (rawKey === 'app') {
      app = normalizeDeviceApp(rawVal);
      if (app === 'custom' && !appLabel) {
        appLabel = rawVal.slice(0, 60);
      } else if (lowerVal.includes('morpheus') && lowerVal.includes('yt')) {
        appLabel = 'Morpheus YT';
      }
    } else if (rawKey === 'applabel' || rawKey === 'label') {
      appLabel = rawVal.slice(0, 60);
    } else if (rawKey === 'query' || rawKey === 'q' || rawKey === 'search') {
      query = rawVal.slice(0, 160);
    } else if (rawKey === 'volume' || rawKey === 'vol') {
      if (lowerVal === 'up' || lowerVal === 'aumentar' || lowerVal === '+') {
        volumeOp = 'up';
      } else if (
        lowerVal === 'down' ||
        lowerVal === 'diminuir' ||
        lowerVal === 'abaixar' ||
        lowerVal === '-'
      ) {
        volumeOp = 'down';
      } else if (lowerVal === 'mute' || lowerVal === 'mutar' || lowerVal === 'mudo') {
        volumeOp = 'mute';
      } else if (lowerVal === 'unmute' || lowerVal === 'desmutar') {
        volumeOp = 'unmute';
      } else {
        const n = Number(lowerVal.replace('%', ''));
        if (Number.isFinite(n) && n >= 0 && n <= 100) {
          volumeOp = 'set';
          volumePercent = Math.round(n);
        }
      }
    } else if (rawKey === 'automation' || rawKey === 'shortcut') {
      automationName = rawVal.slice(0, 80);
    }
  }

  if (!action) {
    if (volumeOp) action = 'system_volume';
    else if (query && app) action = 'open_media';
    else if (app) action = 'open_app';
    else if (automationName) action = 'run_automation';
  }

  if (!action) return undefined;

  return {
    action,
    ...(app ? { app } : {}),
    ...(appLabel ? { appLabel } : {}),
    ...(query ? { query } : {}),
    ...(volumeOp ? { volumeOp } : {}),
    ...(typeof volumePercent === 'number' ? { volumePercent } : {}),
    ...(automationName ? { automationName } : {}),
  };
}

export function extractAndStripTags(raw: string): {
  expression?: ExpressionId;
  appearancePatch?: AppearancePatch;
  alertCommand?: AlertCommand;
  settingsCommand?: SettingsCommand;
  deviceCommand?: DeviceCommand;
  cleaned: string;
} {
  let expression: ExpressionId | undefined;
  let appearancePatch: AppearancePatch | undefined;
  let alertCommand: AlertCommand | undefined;
  let settingsCommand: SettingsCommand | undefined;
  let deviceCommand: DeviceCommand | undefined;

  const cleaned = raw
    .replace(/\[\[mood:([a-z]+)\]\]\s*/gi, (_full, rawMood: string) => {
      const candidate = rawMood.toLowerCase() as ExpressionId;
      if (VALID_EXPRESSIONS.has(candidate)) {
        expression = candidate;
      }
      return '';
    })
    .replace(/\[\[look:([^\]]+)\]\]\s*/gi, (_full, rawLook: string) => {
      const parsedLook = parseLookSpec(rawLook);
      if (parsedLook) {
        appearancePatch = { ...(appearancePatch ?? {}), ...parsedLook };
      }
      return '';
    })
    .replace(/\[\[alert:([^\]]+)\]\]\s*/gi, (_full, rawAlert: string) => {
      const parsedAlert = parseAlertSpec(rawAlert);
      if (parsedAlert) {
        alertCommand = { ...(alertCommand ?? {}), ...parsedAlert };
      }
      return '';
    })
    .replace(/\[\[settings:([^\]]+)\]\]\s*/gi, (_full, rawSettings: string) => {
      const parsedSettings = parseSettingsSpec(rawSettings);
      if (parsedSettings) {
        settingsCommand = { ...(settingsCommand ?? {}), ...parsedSettings };
      }
      return '';
    })
    .replace(/\[\[device:([^\]]+)\]\]\s*/gi, (_full, rawDevice: string) => {
      const parsedDevice = parseDeviceSpec(rawDevice);
      if (parsedDevice) {
        deviceCommand = parsedDevice;
      }
      return '';
    });

  return {
    expression,
    appearancePatch,
    alertCommand,
    settingsCommand,
    deviceCommand,
    cleaned,
  };
}

export class StreamingTagFilter {
  private pending = '';

  push(chunk: string): {
    text: string;
    expression?: ExpressionId;
    appearancePatch?: AppearancePatch;
    alertCommand?: AlertCommand;
    settingsCommand?: SettingsCommand;
    deviceCommand?: DeviceCommand;
  } {
    this.pending += chunk;
    let out = '';
    let expression: ExpressionId | undefined;
    let appearancePatch: AppearancePatch | undefined;
    let alertCommand: AlertCommand | undefined;
    let settingsCommand: SettingsCommand | undefined;
    let deviceCommand: DeviceCommand | undefined;

    while (this.pending.length > 0) {
      const bracketIdx = this.pending.indexOf('[');
      if (bracketIdx === -1) {
        out += this.pending;
        this.pending = '';
        break;
      }

      if (bracketIdx > 0) {
        out += this.pending.slice(0, bracketIdx);
        this.pending = this.pending.slice(bracketIdx);
      }

      if (this.pending.length === 1) {
        break;
      }

      if (!this.pending.startsWith('[[')) {
        out += '[';
        this.pending = this.pending.slice(1);
        continue;
      }

      const closeIdx = this.pending.indexOf(']]');
      if (closeIdx === -1) {
        if (this.pending.length > 320) {
          out += this.pending;
          this.pending = '';
        }
        break;
      }

      const afterClose = closeIdx + 2;
      const hasTrailingSpace = this.pending[afterClose] === ' ';
      const endPos = hasTrailingSpace ? afterClose + 1 : afterClose;
      const tagSlice = this.pending.slice(0, endPos);
      this.pending = this.pending.slice(endPos);

      const extracted = extractAndStripTags(tagSlice);
      if (extracted.expression) expression = extracted.expression;
      if (extracted.appearancePatch) {
        appearancePatch = {
          ...(appearancePatch ?? {}),
          ...extracted.appearancePatch,
        };
      }
      if (extracted.alertCommand) {
        alertCommand = {
          ...(alertCommand ?? {}),
          ...extracted.alertCommand,
        };
      }
      if (extracted.settingsCommand) {
        settingsCommand = {
          ...(settingsCommand ?? {}),
          ...extracted.settingsCommand,
        };
      }
      if (extracted.deviceCommand) {
        deviceCommand = extracted.deviceCommand;
      }
      if (extracted.cleaned) {
        out += extracted.cleaned;
      }
    }

    return {
      text: out,
      expression,
      appearancePatch,
      alertCommand,
      settingsCommand,
      deviceCommand,
    };
  }

  flush(): {
    text: string;
    expression?: ExpressionId;
    appearancePatch?: AppearancePatch;
    alertCommand?: AlertCommand;
    settingsCommand?: SettingsCommand;
    deviceCommand?: DeviceCommand;
  } {
    if (!this.pending) {
      return { text: '' };
    }
    const extracted = extractAndStripTags(this.pending);
    this.pending = '';
    return {
      text: extracted.cleaned,
      expression: extracted.expression,
      appearancePatch: extracted.appearancePatch,
      alertCommand: extracted.alertCommand,
      settingsCommand: extracted.settingsCommand,
      deviceCommand: extracted.deviceCommand,
    };
  }
}
