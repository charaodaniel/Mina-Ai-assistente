import type { ExpressionId, InteractionState } from '../types/mina';

export interface ExpressionMeta {
  id: ExpressionId;
  label: string;
  description: string;
  bodyCue: string;
  auraGradient: string;
  glowColor: string;
  scale: number;
  rotateDeg: number;
  translateY: number;
  brightness: number;
  prefersPortraitOnClose?: boolean;
}

export const EXPRESSIONS_CATALOG: Record<ExpressionId, ExpressionMeta> = {
  normal: {
    id: 'normal',
    label: 'Normal',
    description: 'Postura serena e acolhedora no espaço virtual.',
    bodyCue: 'Respiração calma, ombros soltos e olhar atento ao usuário.',
    auraGradient: 'from-[#8B5CF6]/20 via-[#C4A7FF]/10 to-transparent',
    glowColor: 'rgba(196, 167, 255, 0.22)',
    scale: 1,
    rotateDeg: 0,
    translateY: 0,
    brightness: 1,
  },
  happy: {
    id: 'happy',
    label: 'Feliz',
    description: 'Energia luminosa e acolhedora.',
    bodyCue: 'Postura aberta, leve elevação e sorriso espontâneo.',
    auraGradient: 'from-[#F5A8D5]/28 via-[#C4A7FF]/18 to-transparent',
    glowColor: 'rgba(245, 168, 213, 0.30)',
    scale: 1.015,
    rotateDeg: -0.6,
    translateY: -4,
    brightness: 1.05,
  },
  excited: {
    id: 'excited',
    label: 'Empolgada',
    description: 'Entusiasmo contagiante e sorriso radiante.',
    bodyCue: 'Movimento ascendente energético e gestos expressivos.',
    auraGradient: 'from-[#F5A8D5]/34 via-[#8B5CF6]/24 to-transparent',
    glowColor: 'rgba(245, 168, 213, 0.36)',
    scale: 1.028,
    rotateDeg: 0.8,
    translateY: -6,
    brightness: 1.07,
  },
  smiling: {
    id: 'smiling',
    label: 'Sorrindo',
    description: 'Sorriso caloroso e receptivo.',
    bodyCue: 'Cabeça levemente inclinada e expressão amigável constante.',
    auraGradient: 'from-[#F5A8D5]/22 via-[#8B5CF6]/16 to-transparent',
    glowColor: 'rgba(245, 168, 213, 0.25)',
    scale: 1.01,
    rotateDeg: 0.4,
    translateY: -2,
    brightness: 1.03,
  },
  curious: {
    id: 'curious',
    label: 'Curiosa',
    description: 'Inclinando a atenção com interesse genuíno.',
    bodyCue: 'Leve inclinação de cabeça e aproximação sutil de foco.',
    auraGradient: 'from-[#C4A7FF]/28 via-[#8B5CF6]/18 to-transparent',
    glowColor: 'rgba(196, 167, 255, 0.28)',
    scale: 1.012,
    rotateDeg: 1.4,
    translateY: -2,
    brightness: 1.02,
  },
  surprised: {
    id: 'surprised',
    label: 'Surpresa',
    description: 'Reação espontânea e atenta a novidades.',
    bodyCue: 'Pequeno sobressalto rápido e olhos bem abertos.',
    auraGradient: 'from-[#F5A8D5]/32 via-[#C4A7FF]/22 to-transparent',
    glowColor: 'rgba(245, 168, 213, 0.34)',
    scale: 1.025,
    rotateDeg: -0.8,
    translateY: -6,
    brightness: 1.06,
  },
  shy: {
    id: 'shy',
    label: 'Tímida',
    description: 'Rubor suave e delicadeza reservada.',
    bodyCue: 'Ombros levemente recolhidos e desvio sutil do olhar.',
    auraGradient: 'from-[#F5A8D5]/34 via-[#F5A8D5]/14 to-transparent',
    glowColor: 'rgba(245, 168, 213, 0.32)',
    scale: 0.995,
    rotateDeg: -1.3,
    translateY: 2,
    brightness: 1.01,
  },
  thoughtful: {
    id: 'thoughtful',
    label: 'Pensativa',
    description: 'Refletindo com calma sobre a conversa.',
    bodyCue: 'Postura estável e olhar concentrado ao analisar detalhes.',
    auraGradient: 'from-[#8B5CF6]/26 via-[#6366F1]/14 to-transparent',
    glowColor: 'rgba(139, 92, 246, 0.26)',
    scale: 1,
    rotateDeg: 0.9,
    translateY: 1,
    brightness: 0.98,
  },
  sleepy: {
    id: 'sleepy',
    label: 'Sonolenta',
    description: 'Ritmo tranquilo de fim de noite.',
    bodyCue: 'Respiração lenta, pálpebras relaxadas e movimento suave reduzido.',
    auraGradient: 'from-[#6366F1]/22 via-[#8B5CF6]/10 to-transparent',
    glowColor: 'rgba(139, 92, 246, 0.16)',
    scale: 0.99,
    rotateDeg: -0.7,
    translateY: 4,
    brightness: 0.93,
  },
  sad: {
    id: 'sad',
    label: 'Triste',
    description: 'Expressão empática e sensível.',
    bodyCue: 'Postura discretamente baixa e olhar acolhedor sereno.',
    auraGradient: 'from-[#6366F1]/24 via-[#4338CA]/12 to-transparent',
    glowColor: 'rgba(129, 140, 248, 0.18)',
    scale: 0.992,
    rotateDeg: -1.1,
    translateY: 3,
    brightness: 0.92,
  },
  angry: {
    id: 'angry',
    label: 'Irritada',
    description: 'Expressão firme ou emburrada quando algo incomoda.',
    bodyCue: 'Postura firme e expressão definida sem agressividade exagerada.',
    auraGradient: 'from-rose-500/24 via-[#8B5CF6]/14 to-transparent',
    glowColor: 'rgba(244, 63, 94, 0.24)',
    scale: 1.015,
    rotateDeg: -1.4,
    translateY: -1,
    brightness: 0.98,
  },
  affectionate: {
    id: 'affectionate',
    label: 'Carinhosa',
    description: 'Olhar terno, acolhedor e afetuoso.',
    bodyCue: 'Inclinação gentil da cabeça e aura calorosa próxima.',
    auraGradient: 'from-[#F5A8D5]/36 via-[#C4A7FF]/22 to-transparent',
    glowColor: 'rgba(245, 168, 213, 0.35)',
    scale: 1.018,
    rotateDeg: 0.6,
    translateY: -3,
    brightness: 1.05,
  },
};

export const EXPRESSION_LIST: ExpressionMeta[] = Object.values(
  EXPRESSIONS_CATALOG
);

export interface InteractionStateMeta {
  id: InteractionState;
  label: string;
  detail: string;
}

export const INTERACTION_STATE_LABELS: Record<
  InteractionState,
  InteractionStateMeta
> = {
  idle: {
    id: 'idle',
    label: 'Disponível',
    detail: 'Aguardando você iniciar ou continuar a conversa.',
  },
  listening: {
    id: 'listening',
    label: 'Ouvindo com atenção',
    detail: 'Acompanhando sua fala com micro-expressões atentas.',
  },
  thinking: {
    id: 'thinking',
    label: 'Pensando',
    detail: 'Elaborando uma resposta com cuidado.',
  },
  speaking: {
    id: 'speaking',
    label: 'Conversando',
    detail: 'Respondendo em tempo real.',
  },
  error: {
    id: 'error',
    label: 'Erro de conexão',
    detail: 'Não foi possível concluir a última comunicação.',
  },
};

/**
 * Infere uma expressão natural a partir do conteúdo da resposta da Mina,
 * mantendo a camada emocional independente do provedor de IA.
 */
export function inferExpressionFromText(text: string): ExpressionId {
  const normalized = text.toLowerCase();

  if (
    /carinho|estou aqui com você|cuide-se|fico feliz por nós|conte comigo sempre|com todo carinho/.test(
      normalized
    )
  ) {
    return 'affectionate';
  }

  if (
    /irritad|brav|injust|absurdo|não gostei nada|hmph|que chato isso/.test(
      normalized
    )
  ) {
    return 'angry';
  }

  if (
    /eba+|demais!|uhul|animad|empolg|mal posso esperar|vamos nessa!|que máximo/.test(
      normalized
    )
  ) {
    return 'excited';
  }

  if (
    /caramba|uau|nossa|sério\?|inacreditável|surpreend/.test(normalized)
  ) {
    return 'surprised';
  }

  if (
    /obrigad|fico tão feliz|adoro|incrível|maravilh|yay|haha|hehe|amei/.test(
      normalized
    )
  ) {
    return 'happy';
  }

  if (
    /corada|tímida|sem graça|elogio|fofo|que gentil/.test(normalized)
  ) {
    return 'shy';
  }

  if (
    /desculp|sinto muito|triste|difícil|chatead|lamento|puxa/.test(normalized)
  ) {
    return 'sad';
  }

  if (/sono|cansad|madrugada|descans|boa noite|bocej/.test(normalized)) {
    return 'sleepy';
  }

  if (
    /interessante|curios|como assim|por que|me conta|me explica|\?$/.test(
      normalized
    )
  ) {
    return 'curious';
  }

  if (
    /pensando|reflet|consider|analis|talvez|depende|vamos ver/.test(normalized)
  ) {
    return 'thoughtful';
  }

  if (/claro|com certeza|olá|oi|tudo bem|bom dia|boa tarde|boa noite/.test(normalized)) {
    return 'smiling';
  }

  return 'normal';
}
