import { OUTFIT_CATALOG } from '../core/avatarEngine';
import type {
  AccessoryId,
  AnimationIntensity,
  AppearanceSettings,
  CharacterPosition,
  CharacterScale,
  OutfitId,
  OutfitVariationId,
  PoseMode,
  RendererEngineId,
  SkinId,
} from '../types/mina';
import { wardrobeController } from '../wardrobe/WardrobeController';

const CHARACTER_STORAGE_KEYS = {
  appearance: 'mina.character.appearance',
  outfit: 'mina.character.outfit',
  accessories: 'mina.character.accessories',
  skin: 'mina.character.skin',
  renderer: 'mina.character.renderer',
  framing: 'mina.character.framing',
  scale: 'mina.character.scale',
  position: 'mina.character.position',
  animationIntensity: 'mina.character.animationIntensity',
  expressionOverride: 'mina.character.expressionOverride',
  poseMode: 'mina.character.poseMode',
  walkAnimation: 'mina.character.walkAnimation',
} as const;

const LEGACY_APPEARANCE_KEY = 'mina_appearance_v1';
const TOKYO_NIGHT_MIGRATION_KEY = 'mina.character.tokyo_night_migrated_v1';

export const DEFAULT_CHARACTER_APPEARANCE: AppearanceSettings = {
  outfitId: 'dia-a-dia',
  outfitVariationId: 'default',
  accessories: ['x-clips', 'cherry-blossom'],
  skinId: 'tokyo-night',
  rendererEngine: '2d',
  framing: 'full',
  characterScale: 'normal',
  characterPosition: 'center',
  animationIntensity: 'normal',
  ambientMotion: true,
  walkAnimationEnabled: true,
  expressionOverride: 'auto',
  poseMode: 'auto',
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

export function loadCharacterAppearance(): AppearanceSettings {
  try {
    const appearanceRaw = readKey(CHARACTER_STORAGE_KEYS.appearance);
    const outfitRaw = readKey(CHARACTER_STORAGE_KEYS.outfit);
    const accessoriesRaw = readKey(CHARACTER_STORAGE_KEYS.accessories);
    const skinRaw = readKey(CHARACTER_STORAGE_KEYS.skin);
    const rendererRaw = readKey(CHARACTER_STORAGE_KEYS.renderer);
    const framingRaw = readKey(CHARACTER_STORAGE_KEYS.framing);
    const scaleRaw = readKey(CHARACTER_STORAGE_KEYS.scale);
    const positionRaw = readKey(CHARACTER_STORAGE_KEYS.position);
    const intensityRaw = readKey(CHARACTER_STORAGE_KEYS.animationIntensity);
    const exprRaw = readKey(CHARACTER_STORAGE_KEYS.expressionOverride);
    const poseRaw = readKey(CHARACTER_STORAGE_KEYS.poseMode);

    const legacyRaw = readKey(LEGACY_APPEARANCE_KEY);
    const legacy = legacyRaw
      ? (JSON.parse(legacyRaw) as Partial<AppearanceSettings>)
      : {};

    const candidateOutfit = (appearanceRaw ??
      legacy.outfitId ??
      DEFAULT_CHARACTER_APPEARANCE.outfitId) as OutfitId;

    let accessories = DEFAULT_CHARACTER_APPEARANCE.accessories;
    if (accessoriesRaw) {
      const parsedAcc = JSON.parse(accessoriesRaw) as unknown;
      if (Array.isArray(parsedAcc)) {
        accessories = parsedAcc.filter(
          (a): a is AccessoryId => typeof a === 'string'
        );
      }
    } else if (Array.isArray(legacy.accessories)) {
      accessories = legacy.accessories;
    }

    const rendererEngine: RendererEngineId =
      rendererRaw === 'live2d' || rendererRaw === '3d' || rendererRaw === '2d'
        ? rendererRaw
        : (legacy.rendererEngine ?? '2d');

    const characterScale: CharacterScale =
      scaleRaw === 'compact' || scaleRaw === 'normal' || scaleRaw === 'large'
        ? scaleRaw
        : (legacy.characterScale ?? 'normal');

    const characterPosition: CharacterPosition =
      positionRaw === 'left' ||
      positionRaw === 'center' ||
      positionRaw === 'right'
        ? positionRaw
        : (legacy.characterPosition ?? 'center');

    const animationIntensity: AnimationIntensity =
      intensityRaw === 'subtle' ||
      intensityRaw === 'normal' ||
      intensityRaw === 'expressive'
        ? intensityRaw
        : (legacy.animationIntensity ?? 'normal');

    const poseMode: PoseMode =
      poseRaw === 'auto' || poseRaw === 'standard' || poseRaw === 'moment'
        ? poseRaw
        : (legacy.poseMode ?? 'auto');

    let resolvedSkinId = (skinRaw ??
      legacy.skinId ??
      DEFAULT_CHARACTER_APPEARANCE.skinId) as SkinId;

    if (readKey(TOKYO_NIGHT_MIGRATION_KEY) !== '1') {
      if (resolvedSkinId === 'base') {
        resolvedSkinId = 'tokyo-night';
      }
      writeKey(TOKYO_NIGHT_MIGRATION_KEY, '1');
    }

    const candidate: AppearanceSettings = {
      outfitId: OUTFIT_CATALOG[candidateOutfit]
        ? candidateOutfit
        : DEFAULT_CHARACTER_APPEARANCE.outfitId,
      outfitVariationId: (outfitRaw ??
        legacy.outfitVariationId ??
        DEFAULT_CHARACTER_APPEARANCE.outfitVariationId) as OutfitVariationId,
      accessories,
      skinId: resolvedSkinId,
      rendererEngine,
      framing:
        framingRaw === 'portrait' || framingRaw === 'full'
          ? framingRaw
          : (legacy.framing ?? DEFAULT_CHARACTER_APPEARANCE.framing),
      characterScale,
      characterPosition,
      animationIntensity,
      ambientMotion:
        typeof legacy.ambientMotion === 'boolean'
          ? legacy.ambientMotion
          : DEFAULT_CHARACTER_APPEARANCE.ambientMotion,
      walkAnimationEnabled:
        readKey(CHARACTER_STORAGE_KEYS.walkAnimation) !== null
          ? readKey(CHARACTER_STORAGE_KEYS.walkAnimation) === 'true'
          : typeof legacy.walkAnimationEnabled === 'boolean'
            ? legacy.walkAnimationEnabled
            : DEFAULT_CHARACTER_APPEARANCE.walkAnimationEnabled,
      expressionOverride:
        (exprRaw as AppearanceSettings['expressionOverride']) ??
        legacy.expressionOverride ??
        'auto',
      poseMode,
    };

    return wardrobeController.normalizeSelection(candidate);
  } catch {
    return DEFAULT_CHARACTER_APPEARANCE;
  }
}

export function saveCharacterAppearance(settings: AppearanceSettings): void {
  writeKey(CHARACTER_STORAGE_KEYS.appearance, settings.outfitId);
  writeKey(CHARACTER_STORAGE_KEYS.outfit, settings.outfitVariationId);
  writeKey(
    CHARACTER_STORAGE_KEYS.accessories,
    JSON.stringify(settings.accessories)
  );
  writeKey(CHARACTER_STORAGE_KEYS.skin, settings.skinId);
  writeKey(CHARACTER_STORAGE_KEYS.renderer, settings.rendererEngine);
  writeKey(CHARACTER_STORAGE_KEYS.framing, settings.framing);
  writeKey(CHARACTER_STORAGE_KEYS.scale, settings.characterScale);
  writeKey(CHARACTER_STORAGE_KEYS.position, settings.characterPosition);
  writeKey(
    CHARACTER_STORAGE_KEYS.animationIntensity,
    settings.animationIntensity
  );
  writeKey(
    CHARACTER_STORAGE_KEYS.expressionOverride,
    settings.expressionOverride
  );
  writeKey(CHARACTER_STORAGE_KEYS.poseMode, settings.poseMode ?? 'auto');
  if (typeof settings.walkAnimationEnabled === 'boolean') {
    writeKey(CHARACTER_STORAGE_KEYS.walkAnimation, String(settings.walkAnimationEnabled));
  }
  writeKey(LEGACY_APPEARANCE_KEY, JSON.stringify(settings));
}
