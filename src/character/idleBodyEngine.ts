import type {
  ExpressionId,
  IdleBodyState,
  PersonalityTemperament,
} from '../types/mina';

export interface IdleBodyStateSpec {
  id: IdleBodyState;
  label: string;
  description: string;
  minDurationMs: number;
  maxDurationMs: number;
  /** Ajustes sutis de enquadramento para complementar a deformação WebGL. */
  scaleDelta: number;
  rotateDegDelta: number;
  translateXDelta: number;
  translateYDelta: number;
}

export const IDLE_BODY_STATES: Record<IdleBodyState, IdleBodyStateSpec> = {
  'relaxed-stance': {
    id: 'relaxed-stance',
    label: 'Postura solta',
    description: 'Balanço calmo de peso entre os quadris e respiração leve.',
    minDurationMs: 5600,
    maxDurationMs: 8800,
    scaleDelta: 0,
    rotateDegDelta: 0,
    translateXDelta: 0,
    translateYDelta: 0,
  },
  'look-around': {
    id: 'look-around',
    label: 'Olhando ao redor',
    description: 'Observa o ambiente devagar para um lado e para o outro.',
    minDurationMs: 5800,
    maxDurationMs: 8600,
    scaleDelta: 0.002,
    rotateDegDelta: 0.45,
    translateXDelta: 2,
    translateYDelta: -1,
  },
  'weight-shift-step': {
    id: 'weight-shift-step',
    label: 'Ajuste de apoio',
    description: 'Transfere o peso para uma perna e reajusta a posição do pé livre.',
    minDurationMs: 5400,
    maxDurationMs: 8200,
    scaleDelta: 0,
    rotateDegDelta: 0.75,
    translateXDelta: 4,
    translateYDelta: 1,
  },
  'deep-stretch': {
    id: 'deep-stretch',
    label: 'Respiração e alongamento',
    description: 'Inspira fundo elevando levemente ombros e peito antes de relaxar.',
    minDurationMs: 5000,
    maxDurationMs: 7400,
    scaleDelta: 0.01,
    rotateDegDelta: 0,
    translateXDelta: 0,
    translateYDelta: -3,
  },
  'curious-lean': {
    id: 'curious-lean',
    label: 'Inclinação atenta',
    description: 'Inclina tronco e cabeça com atenção enquanto ergue sutilmente um calcanhar.',
    minDurationMs: 5200,
    maxDurationMs: 7800,
    scaleDelta: 0.009,
    rotateDegDelta: 1.05,
    translateXDelta: 3,
    translateYDelta: -2,
  },
  'playful-tap': {
    id: 'playful-tap',
    label: 'Ritmo leve no pé',
    description: 'Balanço suave no quadril com toquinho discreto na pontinha do pé.',
    minDurationMs: 5000,
    maxDurationMs: 7600,
    scaleDelta: 0.005,
    rotateDegDelta: 0.6,
    translateXDelta: 2,
    translateYDelta: -2,
  },
  'calm-rest': {
    id: 'calm-rest',
    label: 'Descanso sereno',
    description: 'Apoia o corpo de forma tranquila sobre um dos lados e desacelera.',
    minDurationMs: 6500,
    maxDurationMs: 9800,
    scaleDelta: -0.004,
    rotateDegDelta: -0.65,
    translateXDelta: -3,
    translateYDelta: 2,
  },
};

const ALL_IDLE_STATES = Object.keys(IDLE_BODY_STATES) as IdleBodyState[];

export function getIdleStateDurationMs(
  state: IdleBodyState,
  rng: () => number = Math.random
): number {
  const spec = IDLE_BODY_STATES[state] ?? IDLE_BODY_STATES['relaxed-stance'];
  return Math.round(
    spec.minDurationMs + rng() * (spec.maxDurationMs - spec.minDurationMs)
  );
}

export function pickNextIdleBodyState(params: {
  current: IdleBodyState;
  expression: ExpressionId;
  temperament: PersonalityTemperament;
  rng?: () => number;
}): { state: IdleBodyState; sideBias: -1 | 1 } {
  const { current, expression, temperament, rng = Math.random } = params;

  const weights: Record<IdleBodyState, number> = {
    'relaxed-stance': 2.0,
    'look-around': 1.8,
    'weight-shift-step': 1.9,
    'deep-stretch': 1.25,
    'curious-lean': 1.2,
    'playful-tap': 1.0,
    'calm-rest': 1.15,
  };

  // Ajustes conforme expressão emocional atual
  switch (expression) {
    case 'happy':
    case 'excited':
      weights['playful-tap'] += 2.1;
      weights['weight-shift-step'] += 1.0;
      weights['look-around'] += 0.7;
      weights['calm-rest'] *= 0.35;
      break;
    case 'smiling':
    case 'affectionate':
      weights['playful-tap'] += 1.1;
      weights['curious-lean'] += 0.9;
      weights['relaxed-stance'] += 0.7;
      break;
    case 'curious':
    case 'surprised':
      weights['look-around'] += 2.2;
      weights['curious-lean'] += 2.0;
      weights['weight-shift-step'] += 0.6;
      weights['calm-rest'] *= 0.4;
      break;
    case 'thoughtful':
      weights['weight-shift-step'] += 1.4;
      weights['look-around'] += 1.0;
      weights['calm-rest'] += 1.2;
      weights['playful-tap'] *= 0.5;
      break;
    case 'shy':
      weights['calm-rest'] += 1.1;
      weights['weight-shift-step'] += 1.2;
      weights['look-around'] += 0.6;
      weights['deep-stretch'] *= 0.65;
      break;
    case 'sleepy':
    case 'sad':
      weights['calm-rest'] += 2.6;
      weights['deep-stretch'] += 1.4;
      weights['relaxed-stance'] += 0.8;
      weights['playful-tap'] *= 0.2;
      weights['curious-lean'] *= 0.45;
      break;
    case 'angry':
      weights['weight-shift-step'] += 1.8;
      weights['playful-tap'] += 1.2;
      weights['look-around'] += 0.8;
      weights['calm-rest'] *= 0.3;
      break;
    case 'normal':
    default:
      break;
  }

  // Ajustes conforme temperamento da personalidade
  if (temperament === 'playful') {
    weights['playful-tap'] += 1.1;
    weights['look-around'] += 0.7;
    weights['curious-lean'] += 0.6;
  } else if (temperament === 'warm') {
    weights['relaxed-stance'] += 0.7;
    weights['curious-lean'] += 0.5;
    weights['deep-stretch'] += 0.4;
  } else if (temperament === 'calm') {
    weights['calm-rest'] += 1.4;
    weights['deep-stretch'] += 0.8;
    weights['playful-tap'] *= 0.45;
  } else if (temperament === 'direct') {
    weights['weight-shift-step'] += 0.8;
    weights['look-around'] += 0.8;
    weights['calm-rest'] *= 0.75;
  }

  // Evita repetir exatamente o estado imediato anterior
  const candidates = ALL_IDLE_STATES.filter((id) => id !== current);
  const totalWeight = candidates.reduce(
    (sum, id) => sum + Math.max(0.05, weights[id]),
    0
  );

  let roll = rng() * totalWeight;
  let picked: IdleBodyState = candidates[0] ?? 'relaxed-stance';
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
