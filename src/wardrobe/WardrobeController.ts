import { OUTFIT_CATALOG, ROOM_BACKDROPS } from '../core/avatarEngine';
import { eventBus } from '../core/eventBus';
import type {
  AccessoryId,
  AppearanceSettings,
  OutfitId,
  OutfitVariationId,
  SkinId,
} from '../types/mina';

export interface OutfitVariationMeta {
  id: OutfitVariationId;
  label: string;
  description: string;
  compatibleAppearances: OutfitId[];
}

export interface AccessoryMeta {
  id: AccessoryId;
  label: string;
  description: string;
  compatibleAppearances: OutfitId[];
}

export interface SkinMeta {
  id: SkinId;
  label: string;
  description: string;
  overlayGradient: string;
  roomFilter: string;
  roomBgSrc?: string;
}

export const OUTFIT_VARIATIONS: OutfitVariationMeta[] = [
  {
    id: 'default',
    label: 'Conjunto oficial',
    description: 'Configuração visual aprovada completa da aparência atual.',
    compatibleAppearances: [
      'delicate',
      'delicate-full',
      'futuristic',
      'futuristic-combat',
      'delicate-concept',
      'led-matrix',
    ],
  },
  {
    id: 'relaxed',
    label: 'Leve de quarto',
    description: 'Adaptação suave para momentos casuais e descanso no ambiente.',
    compatibleAppearances: ['delicate', 'delicate-full', 'delicate-concept'],
  },
  {
    id: 'stage',
    label: 'Modo holográfico',
    description: 'Realce de contraste para o visual tecnológico e visor LED.',
    compatibleAppearances: ['futuristic', 'futuristic-combat', 'led-matrix'],
  },
];

export const ACCESSORY_CATALOG: AccessoryMeta[] = [
  {
    id: 'x-clips',
    label: 'Presilhas em X',
    description: 'Marca registrada clássica na franja da Mina.',
    compatibleAppearances: [
      'delicate',
      'delicate-full',
      'futuristic',
      'futuristic-combat',
      'delicate-concept',
    ],
  },
  {
    id: 'cherry-blossom',
    label: 'Flor de cerejeira',
    description: 'Detalhe floral rosa característico com pingente delicado.',
    compatibleAppearances: [
      'delicate',
      'delicate-full',
      'futuristic',
      'futuristic-combat',
      'delicate-concept',
    ],
  },
  {
    id: 'holo-ribbon',
    label: 'Laço luminoso',
    description: 'Realce sutil lilás compatível com estética futurista ou LED.',
    compatibleAppearances: ['futuristic', 'futuristic-combat', 'led-matrix'],
  },
];

export const SKIN_CATALOG: SkinMeta[] = [
  {
    id: 'base',
    label: 'Padrão Lilás',
    description: 'Iluminação equilibrada original do quarto virtual da Mina.',
    overlayGradient:
      'from-[#0C081B]/52 via-[#120B26]/22 to-[#090614]/78',
    roomFilter: 'saturate(1) contrast(1)',
  },
  {
    id: 'sakura-night',
    label: 'Noite de Cerejeira',
    description: 'Tons rosados aconchegantes com contraste noturno suave.',
    overlayGradient:
      'from-[#1B0921]/58 via-[#261133]/26 to-[#0B0615]/82',
    roomFilter: 'saturate(1.08) hue-rotate(-6deg)',
  },
  {
    id: 'cyber-violet',
    label: 'Cyber Violeta',
    description: 'Ambientação fria azul-violeta inspirada em interfaces sci-fi.',
    overlayGradient:
      'from-[#090B24]/60 via-[#12163D]/28 to-[#070816]/84',
    roomFilter: 'saturate(1.06) hue-rotate(8deg) contrast(1.03)',
  },
  {
    id: 'tokyo-night',
    label: 'Tokyo Night',
    description:
      'Quarto noturno panorâmico com vista da Torre de Tóquio e luzes neon.',
    overlayGradient:
      'from-[#16161E]/46 via-[#1A1B26]/18 to-[#0B0C14]/78',
    roomFilter: 'saturate(1.04) contrast(1.02)',
    roomBgSrc: ROOM_BACKDROPS.tokyoNight,
  },
];

export class WardrobeController {
  getSkinMeta(skinId: SkinId): SkinMeta {
    return SKIN_CATALOG.find((s) => s.id === skinId) ?? SKIN_CATALOG[0];
  }

  getCompatibleVariations(appearanceId: OutfitId): OutfitVariationMeta[] {
    return OUTFIT_VARIATIONS.filter((v) =>
      v.compatibleAppearances.includes(appearanceId)
    );
  }

  getCompatibleAccessories(appearanceId: OutfitId): AccessoryMeta[] {
    return ACCESSORY_CATALOG.filter((a) =>
      a.compatibleAppearances.includes(appearanceId)
    );
  }

  /**
   * Garante que não haja combinação incompatível ao alternar aparência, roupa ou acessórios.
   */
  normalizeSelection(
    next: AppearanceSettings,
    prev?: AppearanceSettings
  ): AppearanceSettings {
    const candidateAppearance =
      next.outfitId === 'delicate-concept' ? 'delicate-full' : next.outfitId;
    const validAppearance = OUTFIT_CATALOG[candidateAppearance]
      ? candidateAppearance
      : 'delicate';

    const compatibleVariations = this.getCompatibleVariations(validAppearance);
    const validVariation = compatibleVariations.some(
      (v) => v.id === next.outfitVariationId
    )
      ? next.outfitVariationId
      : 'default';

    const compatibleAccIds = new Set(
      this.getCompatibleAccessories(validAppearance).map((a) => a.id)
    );
    const validAccessories = next.accessories.filter((id) =>
      compatibleAccIds.has(id)
    );

    const normalized: AppearanceSettings = {
      ...next,
      outfitId: validAppearance,
      outfitVariationId: validVariation,
      accessories: validAccessories,
      skinId: SKIN_CATALOG.some((s) => s.id === next.skinId)
        ? next.skinId
        : 'base',
    };

    if (prev?.outfitId !== normalized.outfitId) {
      eventBus.emit('character:appearance', { appearance: normalized.outfitId });
    }
    if (prev?.outfitVariationId !== normalized.outfitVariationId) {
      eventBus.emit('character:outfit', {
        outfit: normalized.outfitVariationId,
      });
    }
    if (prev?.skinId !== normalized.skinId) {
      eventBus.emit('character:skin', { skin: normalized.skinId });
    }
    if (
      JSON.stringify(prev?.accessories) !==
      JSON.stringify(normalized.accessories)
    ) {
      eventBus.emit('character:accessories', {
        accessories: normalized.accessories,
      });
    }

    return normalized;
  }
}

export const wardrobeController = new WardrobeController();
