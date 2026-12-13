import { OUTFIT_CATALOG, ROOM_BACKDROPS } from '../core/avatarEngine';
import { eventBus } from '../core/eventBus';
import type {
  AccessoryId,
  AppearanceSettings,
  OutfitId,
  OutfitVariationId,
  SkinId,
  TimeLightingMode,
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
      'trabalho',
      'dia-a-dia',
      'noite',
      'dormir',
      'delicate',
      'delicate-full',
      'futuristic',
      'delicate-concept',
      'led-matrix',
    ],
  },
  {
    id: 'relaxed',
    label: 'Leve de quarto',
    description: 'Adaptação suave para momentos casuais e descanso no ambiente.',
    compatibleAppearances: [
      'dia-a-dia',
      'dormir',
      'delicate',
      'delicate-full',
      'delicate-concept',
    ],
  },
  {
    id: 'stage',
    label: 'Modo holográfico',
    description: 'Realce de contraste para o visual tecnológico e visor LED.',
    compatibleAppearances: [
      'trabalho',
      'noite',
      'futuristic',
      'led-matrix',
    ],
  },
];

export const ACCESSORY_CATALOG: AccessoryMeta[] = [
  {
    id: 'x-clips',
    label: 'Presilhas em X',
    description: 'Marca registrada clássica na franja da Mina.',
    compatibleAppearances: [
      'trabalho',
      'dia-a-dia',
      'noite',
      'dormir',
      'delicate',
      'delicate-full',
      'futuristic',
      'delicate-concept',
    ],
  },
  {
    id: 'cherry-blossom',
    label: 'Flor de cerejeira',
    description: 'Detalhe floral rosa característico com pingente delicado.',
    compatibleAppearances: [
      'trabalho',
      'dia-a-dia',
      'noite',
      'dormir',
      'delicate',
      'delicate-full',
      'futuristic',
      'delicate-concept',
    ],
  },
  {
    id: 'holo-ribbon',
    label: 'Laço luminoso',
    description: 'Realce sutil lilás compatível com estética futurista ou LED.',
    compatibleAppearances: [
      'trabalho',
      'noite',
      'futuristic',
      'led-matrix',
    ],
  },
];

export interface TimeLightingMeta {
  id: Exclude<TimeLightingMode, 'auto'>;
  label: string;
  description: string;
  cssFilter: string;
  tintClass: string;
}

export const TIME_LIGHTING_CATALOG: Record<
  Exclude<TimeLightingMode, 'auto'>,
  TimeLightingMeta
> = {
  morning: {
    id: 'morning',
    label: 'Manhã ensolarada',
    description: 'Luz clara e suave com frescor matinal.',
    cssFilter: 'brightness(1.06) saturate(1.04)',
    tintClass: 'from-[#FDE68A]/10 via-transparent to-[#120A26]/30',
  },
  afternoon: {
    id: 'afternoon',
    label: 'Tarde dourada',
    description: 'Reflexo quente dourado-lilás de fim de tarde.',
    cssFilter: 'brightness(1.02) sepia(0.08) saturate(1.08)',
    tintClass: 'from-[#FDBA74]/14 via-[#F5A8D5]/6 to-[#140B29]/36',
  },
  night: {
    id: 'night',
    label: 'Noite da cidade',
    description: 'Contraste noturno com luzes lilás e urbanas.',
    cssFilter: 'brightness(0.98) saturate(1.06) contrast(1.03)',
    tintClass: 'from-[#0D081E]/24 via-[#8B5CF6]/8 to-[#070512]/48',
  },
  'late-night': {
    id: 'late-night',
    label: 'Madrugada suave',
    description: 'Iluminação indireta baixa e acolhedora para descanso.',
    cssFilter: 'brightness(0.86) saturate(0.95) contrast(1.04)',
    tintClass: 'from-[#070514]/45 via-[#130C2B]/28 to-[#05030D]/66',
  },
};

export function resolveTimeLighting(
  mode: TimeLightingMode = 'auto',
  now: Date = new Date()
): TimeLightingMeta {
  if (mode !== 'auto' && TIME_LIGHTING_CATALOG[mode]) {
    return TIME_LIGHTING_CATALOG[mode];
  }
  const hour = now.getHours();
  if (hour >= 6 && hour < 12) return TIME_LIGHTING_CATALOG.morning;
  if (hour >= 12 && hour < 18) return TIME_LIGHTING_CATALOG.afternoon;
  if (hour >= 18 && hour < 24) return TIME_LIGHTING_CATALOG.night;
  return TIME_LIGHTING_CATALOG['late-night'];
}

export const SKIN_CATALOG: SkinMeta[] = [
  {
    id: 'quarto',
    label: '01 · Quarto Pessoal',
    description:
      'Espaço íntimo da Mina com cama lilás e rosa-claro, pelúcias, livros, estante e janela para a cidade.',
    overlayGradient:
      'from-[#120A26]/36 via-[#1A1034]/14 to-[#0B0616]/72',
    roomFilter: 'saturate(1.03) contrast(1.01)',
    roomBgSrc: ROOM_BACKDROPS.quarto,
  },
  {
    id: 'escritorio',
    label: '02 · Escritório',
    description:
      'Estação de programação e design com dois monitores, teclado mecânico, livros técnicos e painéis discretos.',
    overlayGradient:
      'from-[#100B24]/38 via-[#161032]/14 to-[#090614]/74',
    roomFilter: 'saturate(1.04) contrast(1.02)',
    roomBgSrc: ROOM_BACKDROPS.escritorio,
  },
  {
    id: 'sala',
    label: '03 · Sala de Estar',
    description:
      'Ambiente acolhedor de convivência com sofá macio, mesa de centro, painel multimídia, plantas e vista urbana.',
    overlayGradient:
      'from-[#140B26]/36 via-[#1B1234]/14 to-[#0A0615]/72',
    roomFilter: 'saturate(1.03) contrast(1.01)',
    roomBgSrc: ROOM_BACKDROPS.sala,
  },
  {
    id: 'cozinha',
    label: '04 · Cozinha e Jantar',
    description:
      'Cozinha integrada contemporânea com bancada, cafeteira, mesa de refeições e luz natural da janela.',
    overlayGradient:
      'from-[#140E26]/28 via-[#181230]/10 to-[#0B0716]/68',
    roomFilter: 'saturate(1.02) contrast(1)',
    roomBgSrc: ROOM_BACKDROPS.cozinha,
  },
  {
    id: 'varanda',
    label: '05 · Varanda',
    description:
      'Espaço contemplativo com cadeira confortável, xícara de chá, cerejeiras e vista panorâmica da cidade.',
    overlayGradient:
      'from-[#150A2A]/34 via-[#1C1036]/12 to-[#090514]/72',
    roomFilter: 'saturate(1.05) contrast(1.02)',
    roomBgSrc: ROOM_BACKDROPS.varanda,
  },
  {
    id: 'cidade',
    label: '06 · Cidade Digital',
    description:
      'Bairro digital exterior com cafeterias, livraria, loja de tecnologia e ruas arborizadas com cerejeiras.',
    overlayGradient:
      'from-[#120A28]/34 via-[#191036]/14 to-[#080514]/74',
    roomFilter: 'saturate(1.05) contrast(1.02)',
    roomBgSrc: ROOM_BACKDROPS.cidade,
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
    const rawOutfitId = next.outfitId as string;
    const candidateAppearance: OutfitId =
      rawOutfitId === 'delicate-concept'
        ? 'delicate-full'
        : rawOutfitId === 'futuristic-combat'
          ? 'futuristic'
          : next.outfitId;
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

    const mappedSkin =
      (next.skinId as string) === 'digital-room' ? 'quarto' : next.skinId;

    const normalized: AppearanceSettings = {
      ...next,
      outfitId: validAppearance,
      outfitVariationId: validVariation,
      accessories: validAccessories,
      skinId: SKIN_CATALOG.some((s) => s.id === mappedSkin)
        ? mappedSkin
        : 'quarto',
      lightingMode: next.lightingMode ?? prev?.lightingMode ?? 'auto',
      poseMode: next.poseMode ?? prev?.poseMode ?? 'auto',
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
