import type {
  ExpressionId,
  ListeningMicroState,
  PersonalityTemperament,
} from '../types/mina';

export interface ListeningMicroStateSpec {
  id: ListeningMicroState;
  label: string;
  description: string;
  cueHint: string;
  minDurationMs: number;
  maxDurationMs: number;
  /** Ajustes sutis de enquadramento complementando a malha WebGL. */
  scaleDelta: number;
  rotateDegDelta: number;
  translateXDelta: number;
  translateYDelta: number;
  brightnessDelta: number;
  suggestedExpression: ExpressionId;
}

export const LISTENING_MICRO_STATES: Record<
  ListeningMicroState,
  ListeningMicroStateSpec
> = {
  'attentive-focus': {
    id: 'attentive-focus',
    label: 'Olhar focado',
    description:
      'Mantém atenção serena e estável em quem fala, com respiração calma e receptiva.',
    cueHint: 'Olhar fixo, postura firme e micro-aceno discreto ao som da voz.',
    minDurationMs: 2600,
    maxDurationMs: 4200,
    scaleDelta: 0.005,
    rotateDegDelta: 0.25,
    translateXDelta: 0,
    translateYDelta: -1,
    brightnessDelta: 0.015,
    suggestedExpression: 'normal',
  },
  'curious-head-tilt': {
    id: 'curious-head-tilt',
    label: 'Inclinação curiosa',
    description:
      'Inclina sutilmente a cabeça para o lado demonstrando interesse genuíno.',
    cueHint: 'Cabeça tombada de leve, ombros acompanhando e sobrancelha curiosa.',
    minDurationMs: 2400,
    maxDurationMs: 3900,
    scaleDelta: 0.007,
    rotateDegDelta: 1.15,
    translateXDelta: 2,
    translateYDelta: -1,
    brightnessDelta: 0.02,
    suggestedExpression: 'curious',
  },
  'soft-nod': {
    id: 'soft-nod',
    label: 'Aceno compreensivo',
    description:
      'Faz pequenos acenos cadenciados confirmando que está acompanhando a fala.',
    cueHint: 'Aceno suave de cabeça em resposta às frases e pausas.',
    minDurationMs: 2100,
    maxDurationMs: 3400,
    scaleDelta: 0.006,
    rotateDegDelta: 0.35,
    translateXDelta: 0,
    translateYDelta: 0,
    brightnessDelta: 0.02,
    suggestedExpression: 'smiling',
  },
  'empathetic-lean': {
    id: 'empathetic-lean',
    label: 'Aproximação empática',
    description:
      'Aproxima levemente o tronco com suavidade para ouvir mais de perto.',
    cueHint: 'Leve inclinação à frente, respiração tranquila e olhar próximo.',
    minDurationMs: 2800,
    maxDurationMs: 4500,
    scaleDelta: 0.012,
    rotateDegDelta: 0.55,
    translateXDelta: 1.5,
    translateYDelta: -2.5,
    brightnessDelta: 0.025,
    suggestedExpression: 'affectionate',
  },
  'thoughtful-pause': {
    id: 'thoughtful-pause',
    label: 'Assimilando em pausa',
    description:
      'Desvia o olhar por um instante enquanto processa o que acabou de ouvir.',
    cueHint: 'Cabeça erguida de leve, olhar reflexivo lateral e pausa calma.',
    minDurationMs: 2200,
    maxDurationMs: 3600,
    scaleDelta: 0.001,
    rotateDegDelta: -0.75,
    translateXDelta: -1.5,
    translateYDelta: 0.5,
    brightnessDelta: -0.01,
    suggestedExpression: 'thoughtful',
  },
  'warm-reassure': {
    id: 'warm-reassure',
    label: 'Escuta acolhedora',
    description:
      'Sustenta um sorriso discreto e postura aberta transmitindo conforto.',
    cueHint: 'Micro-sorriso gentil, ombros relaxados e balanço quase imperceptível.',
    minDurationMs: 2700,
    maxDurationMs: 4400,
    scaleDelta: 0.008,
    rotateDegDelta: 0.45,
    translateXDelta: 1,
    translateYDelta: -1.5,
    brightnessDelta: 0.03,
    suggestedExpression: 'smiling',
  },
};

export const LISTENING_MICRO_STATE_LIST: ListeningMicroStateSpec[] =
  Object.values(LISTENING_MICRO_STATES);

const ALL_LISTENING_STATES = Object.keys(
  LISTENING_MICRO_STATES
) as ListeningMicroState[];

export function getListeningMicroDurationMs(
  state: ListeningMicroState,
  audioLevel = 0,
  rng: () => number = Math.random
): number {
  const spec =
    LISTENING_MICRO_STATES[state] ?? LISTENING_MICRO_STATES['attentive-focus'];
  const base =
    spec.minDurationMs + rng() * (spec.maxDurationMs - spec.minDurationMs);
  // Quando a pessoa está falando ativamente no microfone, a cadência responde um pouco mais rápido
  const speechTempoFactor = audioLevel > 0.14 ? 0.84 : 1.0;
  return Math.round(base * speechTempoFactor);
}

export function pickNextListeningMicroState(params: {
  current?: ListeningMicroState;
  expression: ExpressionId;
  temperament: PersonalityTemperament;
  audioLevel?: number;
  rng?: () => number;
}): { state: ListeningMicroState; sideBias: -1 | 1 } {
  const {
    current,
    expression,
    temperament,
    audioLevel = 0,
    rng = Math.random,
  } = params;

  const weights: Record<ListeningMicroState, number> = {
    'attentive-focus': 2.1,
    'curious-head-tilt': 1.7,
    'soft-nod': 1.65,
    'empathetic-lean': 1.35,
    'thoughtful-pause': 1.15,
    'warm-reassure': 1.45,
  };

  // Reatividade ao som da voz ao vivo no microfone
  if (audioLevel > 0.12) {
    weights['soft-nod'] += 1.6;
    weights['attentive-focus'] += 0.9;
    weights['curious-head-tilt'] += 0.85;
    weights['empathetic-lean'] += 0.7;
    weights['thoughtful-pause'] *= 0.45;
  } else {
    weights['thoughtful-pause'] += 0.75;
    weights['warm-reassure'] += 0.45;
  }

  // Ajustes pela expressão emocional atual
  switch (expression) {
    case 'curious':
    case 'surprised':
      weights['curious-head-tilt'] += 2.0;
      weights['attentive-focus'] += 0.8;
      weights['empathetic-lean'] += 0.6;
      break;
    case 'happy':
    case 'excited':
    case 'smiling':
      weights['warm-reassure'] += 1.5;
      weights['soft-nod'] += 1.3;
      weights['curious-head-tilt'] += 0.5;
      break;
    case 'affectionate':
    case 'shy':
      weights['empathetic-lean'] += 1.7;
      weights['warm-reassure'] += 1.6;
      weights['curious-head-tilt'] += 0.6;
      weights['thoughtful-pause'] *= 0.65;
      break;
    case 'thoughtful':
      weights['thoughtful-pause'] += 1.9;
      weights['attentive-focus'] += 1.1;
      weights['soft-nod'] += 0.6;
      break;
    case 'sad':
      weights['empathetic-lean'] += 2.1;
      weights['warm-reassure'] += 1.2;
      weights['soft-nod'] += 0.8;
      weights['curious-head-tilt'] *= 0.5;
      break;
    case 'sleepy':
      weights['thoughtful-pause'] += 1.1;
      weights['warm-reassure'] += 0.9;
      weights['soft-nod'] += 0.7;
      weights['curious-head-tilt'] *= 0.55;
      break;
    case 'angry':
      weights['attentive-focus'] += 1.4;
      weights['thoughtful-pause'] += 1.0;
      weights['warm-reassure'] *= 0.3;
      break;
    case 'normal':
    default:
      break;
  }

  // Ajustes pelo temperamento configurado
  if (temperament === 'warm') {
    weights['empathetic-lean'] += 0.9;
    weights['warm-reassure'] += 1.0;
    weights['soft-nod'] += 0.6;
  } else if (temperament === 'playful') {
    weights['curious-head-tilt'] += 1.2;
    weights['soft-nod'] += 0.8;
    weights['warm-reassure'] += 0.5;
  } else if (temperament === 'calm') {
    weights['attentive-focus'] += 1.1;
    weights['thoughtful-pause'] += 0.9;
    weights['warm-reassure'] += 0.6;
  } else if (temperament === 'direct') {
    weights['attentive-focus'] += 1.3;
    weights['soft-nod'] += 1.0;
    weights['empathetic-lean'] *= 0.7;
  }

  const candidates = current
    ? ALL_LISTENING_STATES.filter((id) => id !== current)
    : ALL_LISTENING_STATES;

  const totalWeight = candidates.reduce(
    (sum, id) => sum + Math.max(0.05, weights[id]),
    0
  );

  let roll = rng() * totalWeight;
  let picked: ListeningMicroState = candidates[0] ?? 'attentive-focus';
  for (const id of candidates) {
    roll -= Math.max(0.05, weights[id]);
    if (roll <= 0) {
      picked = id;
      break;
    }
  }

  const sideBias: -1 | 1 = rng() < 0.5 ? -1 : 1;
  return { state: picked, sideBias };
}
