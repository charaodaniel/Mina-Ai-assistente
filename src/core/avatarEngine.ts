import type { ExpressionId, OutfitId } from '../types/mina';

export const ROOM_BACKDROPS = {
  delicate: '/src/assets/images/room_delicate_bg_1796434882444.jpg',
  futuristic: '/src/assets/images/room_futuristic_bg_1796434885060.jpg',
  tokyoNight: '/src/assets/images/room_tokyo_night_1796769578449.jpg',
} as const;

export const SANCTUARY_BACKDROP_SRC = ROOM_BACKDROPS.delicate;

export interface OutfitDefinition {
  id: OutfitId;
  name: string;
  shortLabel: string;
  subtitle: string;
  description: string;
  kind: 'sprite' | 'scene' | 'led-matrix';
  characterSrc: string;
  portraitSrc: string;
  roomBgSrc: string;
  removeSolidBackdrop: boolean;
  aspectRatio: 'square' | 'portrait' | 'landscape';
  accentHex: string;
  secondaryHex: string;
  expressionAssets?: Partial<Record<ExpressionId, string>>;
}

export const OUTFIT_CATALOG: Record<OutfitId, OutfitDefinition> = {
  delicate: {
    id: 'delicate',
    name: 'Versão Delicada',
    shortLabel: 'Delicada',
    subtitle: 'Vestido floral branco e rosa',
    description:
      'Mina em seu vestido branco e rosa com laços de cerejeira e mangas translúcidas dentro do quarto lilás com vista noturna.',
    kind: 'sprite',
    characterSrc: '/src/assets/images/mina_delicate_clean_1796434884866.jpg',
    portraitSrc: '/src/assets/images/mina_delicate_clean_1796434884866.jpg',
    roomBgSrc: ROOM_BACKDROPS.delicate,
    removeSolidBackdrop: true,
    aspectRatio: 'portrait',
    accentHex: '#F5A8D5',
    secondaryHex: '#C4A7FF',
  },
  futuristic: {
    id: 'futuristic',
    name: 'Versão Futurista',
    shortLabel: 'Futurista',
    subtitle: 'Traje preto e roxo estilizado',
    description:
      'Mina de corpo inteiro com conjunto preto e roxo, detalhes de cerejeira e botas plataforma no quarto gamer roxo.',
    kind: 'sprite',
    characterSrc: '/src/assets/images/mina_futuristic_clean_1796434885797.jpg',
    portraitSrc: '/src/assets/images/mina_futuristic_clean_1796434885797.jpg',
    roomBgSrc: ROOM_BACKDROPS.futuristic,
    removeSolidBackdrop: true,
    aspectRatio: 'portrait',
    accentHex: '#8B5CF6',
    secondaryHex: '#F5A8D5',
  },
  'delicate-concept': {
    id: 'delicate-concept',
    name: 'Delicada · Cama Lilás',
    shortLabel: 'Cama Lilás',
    subtitle: 'Cena integrada no quarto',
    description:
      'Ilustração completa integrada de Mina descansando no quarto iluminado com luz de cerejeira.',
    kind: 'scene',
    characterSrc: '/assets/aistudio/image_1f3d341b.png',
    portraitSrc: '/assets/aistudio/image_1f3d341b.png',
    roomBgSrc: ROOM_BACKDROPS.delicate,
    removeSolidBackdrop: false,
    aspectRatio: 'square',
    accentHex: '#F5A8D5',
    secondaryHex: '#C4A7FF',
  },
  'led-matrix': {
    id: 'led-matrix',
    name: 'Matriz LED Interativa',
    shortLabel: 'Matriz LED',
    subtitle: 'Visor retrô-futurista 64×48',
    description:
      'Display de LEDs expressivos flutuando no ambiente da Mina com olhos que acompanham o cursor e reagem ao chat.',
    kind: 'led-matrix',
    characterSrc: '/src/assets/images/mina_futuristic_clean_1796434885797.jpg',
    portraitSrc: '/src/assets/images/mina_futuristic_clean_1796434885797.jpg',
    roomBgSrc: ROOM_BACKDROPS.futuristic,
    removeSolidBackdrop: false,
    aspectRatio: 'landscape',
    accentHex: '#C4A7FF',
    secondaryHex: '#F5A8D5',
  },
};

export interface ResolvedAvatarAsset {
  src: string;
  alt: string;
  outfit: OutfitDefinition;
  isPortrait: boolean;
}

export function resolveAvatarAsset(
  outfitId: OutfitId,
  framing: 'full' | 'portrait',
  expressionId: ExpressionId
): ResolvedAvatarAsset {
  const outfit = OUTFIT_CATALOG[outfitId] ?? OUTFIT_CATALOG.delicate;
  const customExpressionSrc = outfit.expressionAssets?.[expressionId];

  if (customExpressionSrc) {
    return {
      src: customExpressionSrc,
      alt: `Mina com ${outfit.name} em expressão ${expressionId}`,
      outfit,
      isPortrait: framing === 'portrait',
    };
  }

  const usePortrait = framing === 'portrait';
  return {
    src: usePortrait ? outfit.portraitSrc : outfit.characterSrc,
    alt: `Mina usando ${outfit.name} — cabelos loiro champanhe, olhos lilás, presilhas em X e flor de cerejeira`,
    outfit,
    isPortrait: usePortrait,
  };
}
