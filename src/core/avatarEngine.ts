import type {
  CharacterAnimationState,
  ExpressionId,
  InteractionState,
  OutfitId,
  PoseMode,
} from '../types/mina';

export const ROOM_BACKDROPS = {
  quarto: '/src/assets/images/mina_digital_room_1797021609592.jpg',
  escritorio: '/src/assets/images/mina_escritorio_bg_1797021685183.jpg',
  sala: '/src/assets/images/mina_sala_bg_1797021685880.jpg',
  cozinha: '/src/assets/images/mina_cozinha_bg_1797021685769.jpg',
  varanda: '/src/assets/images/mina_varanda_bg_1797021686088.jpg',
  cidade: '/src/assets/images/mina_cidade_bg_1797021685949.jpg',
  delicate: '/src/assets/images/room_delicate_bg_1796434882444.jpg',
  futuristic: '/src/assets/images/room_futuristic_bg_1796434885060.jpg',
  tokyoNight: '/src/assets/images/room_tokyo_night_1796769578449.jpg',
} as const;

export const SANCTUARY_BACKDROP_SRC = ROOM_BACKDROPS.quarto;

export interface OutfitMomentPose {
  src: string;
  label: string;
  description: string;
  expressions: ExpressionId[];
  animations?: CharacterAnimationState[];
  interactionStates?: InteractionState[];
}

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
  momentPose?: OutfitMomentPose;
  expressionAssets?: Partial<Record<ExpressionId, string>>;
}

export const OUTFIT_CATALOG: Record<OutfitId, OutfitDefinition> = {
  trabalho: {
    id: 'trabalho',
    name: '01 · Trabalho — Profissional',
    shortLabel: 'Trabalho',
    subtitle: 'Blazer branco, óculos e crachá',
    description:
      'Mina em visual profissional elegante: blazer branco ajustado, blusa e calça social escuras, óculos finos, crachá e presilha de sakura com fundo transparente.',
    kind: 'sprite',
    characterSrc: '/src/assets/images/mina_trabalho_std_1797099340422.jpg',
    portraitSrc: '/src/assets/images/mina_trabalho_std_1797099340422.jpg',
    roomBgSrc: ROOM_BACKDROPS.escritorio,
    removeSolidBackdrop: true,
    aspectRatio: 'portrait',
    accentHex: '#C4A7FF',
    secondaryHex: '#F5F0FF',
    momentPose: {
      src: '/src/assets/images/mina_trabalho_sprite_1797021608548.jpg',
      label: 'Postura concentrada',
      description: 'Mãos unidas em atenção quando está pensando ou analisando projetos.',
      expressions: ['thoughtful', 'curious'],
      animations: ['thinking'],
      interactionStates: ['thinking'],
    },
  },
  'dia-a-dia': {
    id: 'dia-a-dia',
    name: '02 · Dia a Dia — Casual',
    shortLabel: 'Dia a Dia',
    subtitle: 'Moletom preto lilás e shorts',
    description:
      'Mina em estilo espontâneo: moletom preto com faixa lilás e emblema de cerejeira, shorts confortáveis, tênis casuais e cabelo solto com fundo transparente.',
    kind: 'sprite',
    characterSrc: '/src/assets/images/mina_diaadia_std_1797099338375.jpg',
    portraitSrc: '/src/assets/images/mina_diaadia_std_1797099338375.jpg',
    roomBgSrc: ROOM_BACKDROPS.sala,
    removeSolidBackdrop: true,
    aspectRatio: 'portrait',
    accentHex: '#C4A7FF',
    secondaryHex: '#F5A8D5',
    momentPose: {
      src: '/src/assets/images/mina_diaadia_sprite_1797021609715.jpg',
      label: 'Piscadela e sinal de paz',
      description: 'Pose descontraída piscando com sinal de paz em momentos alegres ou de reação.',
      expressions: ['happy', 'excited'],
      animations: ['reaction'],
    },
  },
  noite: {
    id: 'noite',
    name: '03 · Noite — Sofisticada',
    shortLabel: 'Noite',
    subtitle: 'Vestido preto e roxo translúcido',
    description:
      'Mina para ocasiões noturnas: vestido preto e roxo-escuro ombro a ombro com laços lilás, mangas translúcidas delicadas e choker de sakura com fundo transparente.',
    kind: 'sprite',
    characterSrc: '/src/assets/images/mina_noite_sprite_1797021610271.jpg',
    portraitSrc: '/src/assets/images/mina_noite_sprite_1797021610271.jpg',
    roomBgSrc: ROOM_BACKDROPS.cidade,
    removeSolidBackdrop: true,
    aspectRatio: 'portrait',
    accentHex: '#8B5CF6',
    secondaryHex: '#F5A8D5',
  },
  dormir: {
    id: 'dormir',
    name: '04 · Dormir — Aconchegante',
    shortLabel: 'Dormir',
    subtitle: 'Pijama lilás pastel e pelúcia',
    description:
      'Mina em clima de descanso: camisola leve em tons lilás e rosa pastel com laços delicados, com pose padrão em pé e pose abraçando seu gatinho de pelúcia nos momentos de carinho.',
    kind: 'sprite',
    characterSrc: '/src/assets/images/mina_dormir_std_1797099338505.jpg',
    portraitSrc: '/src/assets/images/mina_dormir_std_1797099338505.jpg',
    roomBgSrc: ROOM_BACKDROPS.quarto,
    removeSolidBackdrop: true,
    aspectRatio: 'portrait',
    accentHex: '#F5A8D5',
    secondaryHex: '#E5DAFF',
    momentPose: {
      src: '/src/assets/images/mina_dormir_sprite_1797021610802.jpg',
      label: 'Abraçando o gatinho de pelúcia',
      description: 'Surge em momentos carinhosos, sonolentos, tímidos ou ao receber cafuné.',
      expressions: ['affectionate', 'sleepy', 'shy', 'sad'],
      animations: ['reaction'],
    },
  },
  delicate: {
    id: 'delicate',
    name: 'Versão Delicada · Quarto',
    shortLabel: 'Delicada',
    subtitle: 'Vestido floral branco e rosa',
    description:
      'Mina em seu vestido branco e rosa com laços de cerejeira e mangas translúcidas, alternando entre postura em pé e sentada conforme o momento.',
    kind: 'sprite',
    characterSrc: '/src/assets/images/mina_delicate_std_1797099338771.jpg',
    portraitSrc: '/src/assets/images/mina_delicate_std_1797099338771.jpg',
    roomBgSrc: ROOM_BACKDROPS.delicate,
    removeSolidBackdrop: true,
    aspectRatio: 'portrait',
    accentHex: '#F5A8D5',
    secondaryHex: '#C4A7FF',
    momentPose: {
      src: '/src/assets/images/mina_delicate_clean_1796434884866.jpg',
      label: 'Sentada aconchegante',
      description: 'Pose relaxada em momentos de proximidade, timidez ou conversa calma.',
      expressions: ['affectionate', 'shy', 'sleepy', 'thoughtful'],
      animations: ['reaction'],
    },
  },
  'delicate-full': {
    id: 'delicate-full',
    name: 'Versão Delicada Clássica',
    shortLabel: 'Vestido Longo',
    subtitle: 'Vestido floral longo de gala',
    description:
      'Mina de corpo inteiro em pé com vestido floral longo de cerejeira, laços rosas e fundo transparente recortado.',
    kind: 'sprite',
    characterSrc: '/src/assets/images/mina_vestido_std_1797099341049.jpg',
    portraitSrc: '/src/assets/images/mina_vestido_std_1797099341049.jpg',
    roomBgSrc: ROOM_BACKDROPS.delicate,
    removeSolidBackdrop: true,
    aspectRatio: 'portrait',
    accentHex: '#F5A8D5',
    secondaryHex: '#C4A7FF',
    momentPose: {
      src: '/src/assets/images/mina_vestido_longo_sprite_1797022296695.jpg',
      label: 'Postura de gala delicada',
      description: 'Mãos suavemente unidas à frente em saudações e momentos especiais.',
      expressions: ['affectionate', 'happy', 'shy', 'curious'],
      animations: ['reaction'],
    },
  },
  futuristic: {
    id: 'futuristic',
    name: 'Versão Futurista · Gamer',
    shortLabel: 'Futurista',
    subtitle: 'Traje preto e roxo estilizado',
    description:
      'Mina de corpo inteiro com conjunto preto e roxo, detalhes de cerejeira e botas plataforma com fundo transparente.',
    kind: 'sprite',
    characterSrc: '/src/assets/images/mina_futuristic_std_1797099339818.jpg',
    portraitSrc: '/src/assets/images/mina_futuristic_std_1797099339818.jpg',
    roomBgSrc: ROOM_BACKDROPS.futuristic,
    removeSolidBackdrop: true,
    aspectRatio: 'portrait',
    accentHex: '#8B5CF6',
    secondaryHex: '#F5A8D5',
    momentPose: {
      src: '/src/assets/images/mina_futuristic_clean_1796434885797.jpg',
      label: 'Pose estilizada gamer',
      description: 'Mão junto ao rosto em momentos curiosos, empolgados ou de reação.',
      expressions: ['curious', 'excited', 'surprised', 'shy'],
      animations: ['reaction'],
    },
  },
  'delicate-concept': {
    id: 'delicate-concept',
    name: 'Versão Delicada Clássica',
    shortLabel: 'Vestido Longo',
    subtitle: 'Vestido floral longo de gala',
    description:
      'Mina de corpo inteiro em pé com vestido floral longo de cerejeira, laços rosas e fundo transparente recortado.',
    kind: 'sprite',
    characterSrc: '/src/assets/images/mina_vestido_std_1797099341049.jpg',
    portraitSrc: '/src/assets/images/mina_vestido_std_1797099341049.jpg',
    roomBgSrc: ROOM_BACKDROPS.delicate,
    removeSolidBackdrop: true,
    aspectRatio: 'portrait',
    accentHex: '#F5A8D5',
    secondaryHex: '#C4A7FF',
    momentPose: {
      src: '/src/assets/images/mina_vestido_longo_sprite_1797022296695.jpg',
      label: 'Postura de gala delicada',
      description: 'Mãos suavemente unidas à frente em saudações e momentos especiais.',
      expressions: ['affectionate', 'happy', 'shy', 'curious'],
      animations: ['reaction'],
    },
  },
  'led-matrix': {
    id: 'led-matrix',
    name: 'Matriz LED Interativa',
    shortLabel: 'Matriz LED',
    subtitle: 'Visor retrô-futurista 64×48',
    description:
      'Display de LEDs expressivos flutuando no ambiente da Mina com olhos que acompanham o cursor e reagem ao chat.',
    kind: 'led-matrix',
    characterSrc: '/src/assets/images/mina_futuristic_std_1797099339818.jpg',
    portraitSrc: '/src/assets/images/mina_futuristic_std_1797099339818.jpg',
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
  isMomentPose: boolean;
  momentPoseSrc?: string;
  poseLabel: string;
}

export interface ResolveAvatarContext {
  animation?: CharacterAnimationState;
  interactionState?: InteractionState;
  poseMode?: PoseMode;
}

export function resolveAvatarAsset(
  outfitId: OutfitId,
  framing: 'full' | 'portrait',
  expressionId: ExpressionId,
  context?: ResolveAvatarContext
): ResolvedAvatarAsset {
  const outfit = OUTFIT_CATALOG[outfitId] ?? OUTFIT_CATALOG.delicate;
  const customExpressionSrc = outfit.expressionAssets?.[expressionId];
  const poseMode = context?.poseMode ?? 'auto';
  const moment = outfit.momentPose;

  if (customExpressionSrc) {
    return {
      src: customExpressionSrc,
      alt: `Mina com ${outfit.name} em expressão ${expressionId}`,
      outfit,
      isPortrait: framing === 'portrait',
      isMomentPose: false,
      momentPoseSrc: moment?.src,
      poseLabel: 'Expressão dedicada',
    };
  }

  let useMomentPose = false;
  if (moment && outfit.kind === 'sprite') {
    if (poseMode === 'moment') {
      useMomentPose = true;
    } else if (poseMode === 'auto') {
      const anim = context?.animation ?? 'idle';
      const state = context?.interactionState ?? 'idle';
      const matchesExpr = moment.expressions.includes(expressionId);
      const matchesAnim =
        Boolean(moment.animations?.includes(anim)) &&
        expressionId !== 'normal';
      const matchesState =
        Boolean(moment.interactionStates?.includes(state)) &&
        expressionId !== 'normal';
      useMomentPose = matchesExpr || matchesAnim || matchesState;
    }
  }

  const usePortrait = framing === 'portrait';
  const baseSrc = usePortrait ? outfit.portraitSrc : outfit.characterSrc;
  const src = useMomentPose && moment ? moment.src : baseSrc;

  return {
    src,
    alt: `Mina usando ${outfit.name} — cabelos loiro champanhe, olhos lilás, presilhas em X e flor de cerejeira`,
    outfit,
    isPortrait: usePortrait,
    isMomentPose: useMomentPose,
    momentPoseSrc: moment?.src,
    poseLabel: useMomentPose && moment ? moment.label : 'Pose padrão em pé',
  };
}
