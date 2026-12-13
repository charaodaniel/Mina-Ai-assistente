import type {
  CharacterAnimationState,
  ExpressionId,
  InteractionState,
  InteractiveUiContext,
  OutfitId,
  PersonalityConfig,
  SkinId,
  TouchRegion,
} from '../types/mina';

export interface TouchReactionInput {
  region: TouchRegion;
  personality: PersonalityConfig;
  currentExpression: ExpressionId;
  interactionState?: InteractionState;
  outfitId: OutfitId;
  skinId: SkinId;
  uiContext?: InteractiveUiContext;
  uiLabel?: string;
  now?: number;
}

export interface TouchReactionResult {
  id: string;
  region: TouchRegion;
  expression: ExpressionId;
  animation: CharacterAnimationState;
  visualOnly: boolean;
  streakCount: number;
  durationMs: number;
  text?: string;
  speechText?: string;
}

export interface ShortTermTouchMemorySnapshot {
  lastRegion: TouchRegion | null;
  lastCandidateId: string | null;
  rapidStreak: number;
  recentCandidateIds: string[];
  totalTouches: number;
}

interface ReactionCandidate {
  id: string;
  expression: ExpressionId;
  animation: CharacterAnimationState;
  visualOnly?: boolean;
  lines?: string[];
  temperaments?: PersonalityConfig['temperament'][];
  minStreak?: number;
  maxStreak?: number;
  requireLongPauseMs?: number;
  uiContexts?: InteractiveUiContext[];
}

const REGION_POOLS: Record<TouchRegion, ReactionCandidate[]> = {
  empty: [
    {
      id: 'empty-return-pause',
      expression: 'smiling',
      animation: 'greeting',
      requireLongPauseMs: 45_000,
      lines: [
        'Oi{name}! Que bom que voltou — tava aqui olhando o cantinho e esperando você.',
        'Olha só quem apareceu! Tava quietinha aqui só pensando nos meus projetos.',
      ],
    },
    {
      id: 'empty-curious-1',
      expression: 'curious',
      animation: 'thinking',
      maxStreak: 1,
      lines: [
        'Ei{name}... tocou aí no nada por quê? Viu alguma coisa no cenário?',
        'Hmm? Tem alguma coisa interessante aí do lado que eu não percebi?',
        'Você tocou no espacinho vazio... tá olhando o quarto ou chamando minha atenção?',
      ],
    },
    {
      id: 'empty-playful-1',
      expression: 'smiling',
      animation: 'reaction',
      maxStreak: 2,
      temperaments: ['playful', 'warm'],
      lines: [
        'Ei, eu tô bem aqui, tá? Não vai me trocar pela parede do quarto!',
        'Haha, se você queria chamar minha atenção, conseguiu direitinho.',
        'Tô aqui pertinho{name}! Quer conversar ou explorar outro cantinho comigo?',
      ],
    },
    {
      id: 'empty-spontaneous-2',
      expression: 'happy',
      animation: 'greeting',
      minStreak: 2,
      maxStreak: 2,
      lines: [
        'Opa, outro toque por aí! Tá me chamando sem querer falar?',
        'Ei, já é o segundo toque no cenário — quer mudar de cômodo agora?',
      ],
    },
    {
      id: 'empty-streak-3',
      expression: 'curious',
      animation: 'reaction',
      minStreak: 3,
      lines: [
        'Ei{name}, eu tô bem aqui no meio da tela, viu? Tá testando meu reflexo?',
        'Haha, tá clicando ao redor só pra me ver olhar de um lado pro outro, né?',
        'Três toques seguidos no ar! Pronto, ganhou 100% da minha atenção.',
      ],
    },
    {
      id: 'empty-calm-visual',
      expression: 'curious',
      animation: 'idle',
      visualOnly: true,
    },
  ],

  hair: [
    {
      id: 'hair-happy-1',
      expression: 'happy',
      animation: 'reaction',
      maxStreak: 1,
      lines: [
        'Hehe, cuidado com a minha presilha de sakura! Mas confesso que gosto quando mexe no meu cabelo.',
        'Ei{name}, vai desarrumar meus cachos assim... quer dizer, até que é gostosinho.',
        'Ahh, meu cabelo! Acabei de ajeitar a franja... mas por você eu deixo passar.',
      ],
    },
    {
      id: 'hair-affectionate-2',
      expression: 'affectionate',
      animation: 'idle',
      minStreak: 2,
      maxStreak: 2,
      lines: [
        'Hmm... fazer carinho no cabelo assim dá até uma calmaria boa.',
        'Sabia que minha presilha de cerejeira é minha parte favorita do visual? Você reparou mesmo!',
        'Haha, tá testando de novo se meu cabelo é macio mesmo? É sim!',
      ],
    },
    {
      id: 'hair-streak-3',
      expression: 'shy',
      animation: 'reaction',
      minStreak: 3,
      lines: [
        'E-ei, já é a terceira vez mexendo na minha franja! Vai acabar bagunçando tudo, hehe.',
        'Se continuar enrolando meu cabelo assim{name}, eu vou ficar toda boba aqui!',
      ],
    },
    {
      id: 'hair-visual-1',
      expression: 'smiling',
      animation: 'reaction',
      visualOnly: true,
    },
  ],

  face: [
    {
      id: 'face-surprised-1',
      expression: 'surprised',
      animation: 'reaction',
      maxStreak: 1,
      lines: [
        'Uaa! Que susto{name}! Tocou bem na minha bochecha do nada!',
        'Opa! Me pegou desprevenida com esse toque no rosto!',
      ],
    },
    {
      id: 'face-shy-2',
      expression: 'shy',
      animation: 'reaction',
      minStreak: 2,
      maxStreak: 2,
      lines: [
        'E-ei, no rosto de novo tão de perto? Agora fiquei toda corada...',
        'Para de apertar minha bochecha, vai! Assim eu perco a pose.',
        'Bochecha não é botão de ligar, sabia{name}? Hehe!',
      ],
    },
    {
      id: 'face-pout-streak-3',
      expression: 'angry',
      animation: 'reaction',
      minStreak: 3,
      lines: [
        'Hmph! Já é a terceira vez que cutuca meu rosto! Tá querendo implicar comigo, é?',
        'Ei, calma aí com esse dedo na minha bochecha! Hmph... mas até que eu dou risada.',
        'Ok, você venceu — tô fingindo cara brava mas quase rindo aqui!',
      ],
    },
    {
      id: 'face-visual-1',
      expression: 'shy',
      animation: 'reaction',
      visualOnly: true,
    },
  ],

  head: [
    {
      id: 'head-affectionate-1',
      expression: 'affectionate',
      animation: 'greeting',
      maxStreak: 1,
      lines: [
        'Aww... cafuné? Assim eu fico toda derretida e confortável aqui.',
        'Que carinho bom{name}... parece que até o dia fica mais leve assim.',
        'Ei! Gostei do toque na cabeça — deu um ânimo extra na hora.',
      ],
    },
    {
      id: 'head-cozy-2',
      expression: 'happy',
      animation: 'idle',
      minStreak: 2,
      maxStreak: 2,
      lines: [
        'Mmm... continua assim que eu até relaxo os ombros aqui.',
        'Obrigada pelo carinho de novo! Tô me sentindo super bem cuidada hoje.',
        'Mmh... cafuné repetido dá até uma paz boa...',
      ],
    },
    {
      id: 'head-playful-streak-3',
      expression: 'shy',
      animation: 'reaction',
      minStreak: 3,
      lines: [
        'Três vezes seguidas na cabeça?! Vai me deixar toda mimada desse jeito, hehe!',
        'Se continuar fazendo cafuné sem parar{name}, eu não vou querer sair daqui nunca mais!',
        'Haha, tá bom, já entendi que você adora fazer carinho na minha cabeça!',
      ],
    },
    {
      id: 'head-visual-1',
      expression: 'affectionate',
      animation: 'idle',
      visualOnly: true,
    },
  ],

  shoulders: [
    {
      id: 'shoulders-curious-1',
      expression: 'curious',
      animation: 'reaction',
      maxStreak: 1,
      lines: [
        'Oi! Tocou no meu ombro como quem diz "ei, Mina" — tô te ouvindo!',
        'Opa! Chamando atenção no ombro? Pode falar comigo!',
      ],
    },
    {
      id: 'shoulders-smiling-2',
      expression: 'smiling',
      animation: 'greeting',
      minStreak: 2,
      maxStreak: 2,
      lines: [
        'Presente! Precisa de ajuda com alguma coisa ou só veio testar meus reflexos?',
        'Haha, senti o cutucão no ombro de novo! Qual é a boa de agora?',
      ],
    },
    {
      id: 'shoulders-streak-3',
      expression: 'happy',
      animation: 'reaction',
      minStreak: 3,
      lines: [
        'Ei, tá fazendo aquela brincadeira de tocar no ombro e fingir que não foi você, é?',
        'Três toques no ombro já! Olhei pro lado certo dessa vez, hehe.',
      ],
    },
    {
      id: 'shoulders-visual-1',
      expression: 'curious',
      animation: 'reaction',
      visualOnly: true,
    },
  ],

  body: [
    {
      id: 'body-playful-1',
      expression: 'happy',
      animation: 'reaction',
      maxStreak: 1,
      lines: [
        'Haha, ei! Tava vendo se meu look de hoje ficou legal mesmo?',
        'Gostou dessa roupa? Eu escolhi pensando em ficar bem à vontade com você.',
      ],
    },
    {
      id: 'body-surprised-2',
      expression: 'surprised',
      animation: 'reaction',
      minStreak: 2,
      maxStreak: 2,
      lines: [
        'Eita! Cuidado aí que dá cócegas, haha!',
        'Uaa, segundo cutucão surpresa não vale! Quase pulei aqui.',
      ],
    },
    {
      id: 'body-streak-3',
      expression: 'angry',
      animation: 'reaction',
      minStreak: 3,
      lines: [
        'Ei, ei! Tá fazendo cócegas de propósito agora?! Hmph!',
        'Já deu três cutucões! Se continuar assim eu vou desviar, haha!',
      ],
    },
    {
      id: 'body-visual-1',
      expression: 'surprised',
      animation: 'reaction',
      visualOnly: true,
    },
  ],

  other: [
    {
      id: 'other-smiling-1',
      expression: 'smiling',
      animation: 'reaction',
      maxStreak: 1,
      lines: [
        'Reparou nos detalhes do meu visual de hoje? Ficou bem caprichado, né!',
        'Haha, até na ponta da roupa você repara! Adoro sua atenção aos detalhes.',
      ],
    },
    {
      id: 'other-curious-2',
      expression: 'curious',
      animation: 'thinking',
      minStreak: 2,
      lines: [
        'Hm? Que foi{name}? Queria testar outro visual ou cenário comigo?',
        'Ei, tá apertando os cantinhos do meu avatar pra ver como eu me mexo, né?',
      ],
    },
    {
      id: 'other-visual-1',
      expression: 'happy',
      animation: 'reaction',
      visualOnly: true,
    },
  ],

  ui: [
    {
      id: 'ui-outfit',
      expression: 'happy',
      animation: 'transition',
      uiContexts: ['outfit', 'appearance'],
      lines: [
        'Opa, vamos dar uma repaginada no meu visual de hoje?',
        'Adoro quando você explora o guarda-roupa e o cenário comigo!',
      ],
    },
    {
      id: 'ui-voice',
      expression: 'smiling',
      animation: 'reaction',
      uiContexts: ['voice'],
      lines: [
        'Ajustando minha voz por aí? Me avisa como prefere me ouvir!',
        'Prontinho, áudio ajustado do seu jeito.',
      ],
    },
    {
      id: 'ui-mic',
      expression: 'curious',
      animation: 'reaction',
      uiContexts: ['mic'],
      lines: [
        'Tô ouvindo! Pode falar comigo naturalmente.',
        'Microfone pronto — manda ver que eu tô prestando atenção!',
      ],
    },
    {
      id: 'ui-code',
      expression: 'excited',
      animation: 'greeting',
      uiContexts: ['code'],
      lines: [
        'Abrindo meu monitor de código! Se quiser que eu programe algo, é só pedir.',
        'Hora de codar! Meu monitor tá prontinho aqui do lado.',
      ],
    },
    {
      id: 'ui-expressions',
      expression: 'shy',
      animation: 'reaction',
      uiContexts: ['expressions'],
      lines: [
        'Hehe, vai dar uma olhada nas minhas expressões e micro-reações?',
        'Curioso pra ver meu humor de perto? Fica à vontade!',
      ],
    },
    {
      id: 'ui-memory',
      expression: 'affectionate',
      animation: 'idle',
      uiContexts: ['memory', 'history'],
      lines: [
        'Dando uma olhada nas nossas lembranças e conversas antigas?',
        'Guardo com carinho tudo que você pede pra eu lembrar!',
      ],
    },
    {
      id: 'ui-settings',
      expression: 'thoughtful',
      animation: 'thinking',
      uiContexts: ['settings', 'personality', 'usage'],
      lines: [
        'Ajustando meus detalhes nos bastidores? Qualquer coisa pode me pedir por voz também.',
        'Adoro ficar ainda mais do seu jeitinho!',
      ],
    },
    {
      id: 'ui-chat-activities',
      expression: 'smiling',
      animation: 'greeting',
      uiContexts: ['chat', 'activities', 'general'],
      lines: [
        'Bora lá! O que você quer fazer agora?',
        'Tô aqui acompanhando tudo o que você abre!',
      ],
    },
    {
      id: 'ui-visual-only',
      expression: 'curious',
      animation: 'reaction',
      visualOnly: true,
    },
  ],
};

function getContextualLine(
  outfitId: OutfitId,
  skinId: SkinId,
  region: TouchRegion
): string | null {
  if (region === 'body' || region === 'other') {
    if (outfitId === 'trabalho') {
      return 'E aí, o que achou do meu blazer hoje? Tô pronta para resolver qualquer projeto com você!';
    }
    if (outfitId === 'dormir') {
      return 'Esse pijaminha é tão macio que dá vontade de ficar só relaxando no quarto...';
    }
    if (outfitId === 'noite') {
      return 'Esse vestido roxo tem um caimento super elegante, né? Fiquei feliz que você reparou.';
    }
    if (outfitId === 'dia-a-dia') {
      return 'Esse moletom lilás é o meu favorito pra passar o dia conversando sem pressa!';
    }
  }
  if (region === 'empty') {
    if (skinId === 'varanda') {
      return 'Olha essas pétalas na varanda... a vista daqui tá linda hoje, né?';
    }
    if (skinId === 'cozinha') {
      return 'Tocou aí perto da bancada — aceita um café ou um chá quentinho enquanto a gente conversa?';
    }
    if (skinId === 'cidade') {
      return 'As luzes da cidade digital tão brilhando bastante hoje... tá curtindo o passeio?';
    }
  }
  return null;
}

export function classifyInteractiveUiContext(
  target: EventTarget | null
): { uiContext: InteractiveUiContext; uiLabel?: string } | null {
  if (typeof Element === 'undefined' || !(target instanceof Element)) {
    return null;
  }

  // Ignora cliques diretamente dentro de campos de digitação ou balões de código para não distrair
  if (target.closest('textarea, input, select, pre, code')) {
    return null;
  }

  const control = target.closest(
    'button, a, [role="button"], [role="menuitem"], [role="switch"]'
  );
  if (!control) return null;

  const explicit = control.getAttribute('data-mina-ui-context') as InteractiveUiContext | null;
  const label =
    control.getAttribute('aria-label') ||
    control.getAttribute('title') ||
    control.textContent?.trim().slice(0, 48) ||
    undefined;

  if (explicit) {
    return { uiContext: explicit, uiLabel: label };
  }

  const hint = `${label ?? ''}`.toLowerCase();
  if (/apar[eê]ncia|roupa|visual|vestido|traje/.test(hint)) {
    return { uiContext: 'outfit', uiLabel: label };
  }
  if (/silenciar|ativar voz|muda|\bvoz\b/.test(hint)) {
    return { uiContext: 'voice', uiLabel: label };
  }
  if (/microfone|chamada|gravar|falar|ouvindo|oi, mina/.test(hint)) {
    return { uiContext: 'mic', uiLabel: label };
  }
  if (/monitor|c[oó]digo|preview/.test(hint)) {
    return { uiContext: 'code', uiLabel: label };
  }
  if (/express[oõ]es|humor/.test(hint)) {
    return { uiContext: 'expressions', uiLabel: label };
  }
  if (/personalidade|perfil/.test(hint)) {
    return { uiContext: 'personality', uiLabel: label };
  }
  if (/mem[oó]ria|hist[oó]rico/.test(hint)) {
    return { uiContext: 'memory', uiLabel: label };
  }
  if (/atividades|a[cç][oõ]es/.test(hint)) {
    return { uiContext: 'activities', uiLabel: label };
  }
  if (/consumo|alertas|tokens|api/.test(hint)) {
    return { uiContext: 'usage', uiLabel: label };
  }
  if (/configura|ajustes/.test(hint)) {
    return { uiContext: 'settings', uiLabel: label };
  }
  if (/chat|conversa|expandir/.test(hint)) {
    return { uiContext: 'chat', uiLabel: label };
  }

  return { uiContext: 'general', uiLabel: label };
}

class TouchInteractionEngine {
  private recentIds: string[] = [];
  private recentLines: string[] = [];
  private lastTapAt = 0;
  private lastSpeechAt = 0;
  private lastUiSpeechAt = 0;
  private lastRegion: TouchRegion | null = null;
  private lastCandidateId: string | null = null;
  private rapidStreak = 0;
  private totalTouches = 0;

  resetMemory(): void {
    this.recentIds = [];
    this.recentLines = [];
    this.lastTapAt = 0;
    this.lastSpeechAt = 0;
    this.lastUiSpeechAt = 0;
    this.lastRegion = null;
    this.lastCandidateId = null;
    this.rapidStreak = 0;
    this.totalTouches = 0;
  }

  getMemorySnapshot(): ShortTermTouchMemorySnapshot {
    return {
      lastRegion: this.lastRegion,
      lastCandidateId: this.lastCandidateId,
      rapidStreak: this.rapidStreak,
      recentCandidateIds: [...this.recentIds],
      totalTouches: this.totalTouches,
    };
  }

  triggerReaction(input: TouchReactionInput): TouchReactionResult {
    const now = input.now ?? Date.now();
    const elapsedSinceTap = this.lastTapAt > 0 ? now - this.lastTapAt : Infinity;
    const elapsedSinceSpeech =
      this.lastSpeechAt > 0 ? now - this.lastSpeechAt : Infinity;
    const elapsedSinceUiReaction =
      this.lastUiSpeechAt > 0 ? now - this.lastUiSpeechAt : Infinity;

    this.totalTouches += 1;

    // Cliques em botões/controles da interface geram apenas reação visual sutil (sem narrar o que foi clicado)
    if (input.region === 'ui') {
      this.lastTapAt = now;
      this.lastRegion = 'ui';
      if (elapsedSinceUiReaction < 3200) {
        return {
          id: `ui-subtle-${now}`,
          region: 'ui',
          expression: input.currentExpression,
          animation: 'idle',
          visualOnly: true,
          streakCount: 1,
          durationMs: 1200,
        };
      }
      this.lastUiSpeechAt = now;
      const uiExprMap: Record<InteractiveUiContext, ExpressionId> = {
        outfit: 'smiling',
        appearance: 'smiling',
        voice: 'curious',
        mic: 'curious',
        code: 'excited',
        expressions: 'shy',
        personality: 'thoughtful',
        memory: 'affectionate',
        history: 'affectionate',
        activities: 'happy',
        usage: 'thoughtful',
        settings: 'thoughtful',
        chat: 'smiling',
        general: 'curious',
      };
      const uiExpr =
        (input.uiContext && uiExprMap[input.uiContext]) || 'curious';
      return {
        id: `ui-visual-${now}`,
        region: 'ui',
        expression: uiExpr,
        animation: 'reaction',
        visualOnly: true,
        streakCount: 1,
        durationMs: 1800,
      };
    }

    if (elapsedSinceTap < 6800 && this.lastRegion === input.region) {
      this.rapidStreak += 1;
    } else if (elapsedSinceTap < 2800) {
      this.rapidStreak = Math.min(4, this.rapidStreak + 1);
    } else {
      this.rapidStreak = 1;
    }

    this.lastTapAt = now;
    this.lastRegion = input.region;

    const pool = REGION_POOLS[input.region] ?? REGION_POOLS.empty;
    const isBusyState =
      input.interactionState === 'thinking' ||
      input.interactionState === 'speaking';

    const speechCooldownMs = input.region === 'empty' ? 9500 : 6200;
    const cooldownElapsed =
      elapsedSinceSpeech >=
      (this.rapidStreak >= 3 ? 2800 : speechCooldownMs);

    // Nem todo toque precisa de fala: toques espaçados alternam entre reação visual silenciosa e fala espontânea
    const spontaneousSpeechChance =
      this.rapidStreak >= 3
        ? 0.9
        : this.rapidStreak === 2
          ? 0.65
          : input.region === 'empty'
            ? 0.4
            : 0.62;
    const wantsToSpeak =
      !isBusyState &&
      cooldownElapsed &&
      (this.totalTouches === 1 || Math.random() < spontaneousSpeechChance);

    // Se estava sonolenta e recebeu toque físico, acorda suavemente primeiro
    if (
      input.currentExpression === 'sleepy' &&
      input.region !== 'empty' &&
      !isBusyState &&
      cooldownElapsed
    ) {
      this.lastSpeechAt = now;
      const wakeLine =
        'Mmh...? Oi! Senti seu toque e acordei rapidinho — tá tudo bem?';
      this.recentLines = [...this.recentLines.slice(-9), wakeLine];
      return {
        id: `wake-touch-${now}`,
        region: input.region,
        expression: 'surprised',
        animation: 'reaction',
        visualOnly: false,
        streakCount: this.rapidStreak,
        durationMs: 4800,
        text: wakeLine,
        speechText: wakeLine,
      };
    }

    let eligible = pool.filter((item) => {
      if (item.minStreak && this.rapidStreak < item.minStreak) return false;
      if (item.maxStreak && this.rapidStreak > item.maxStreak) return false;
      if (
        item.requireLongPauseMs &&
        (elapsedSinceTap === Infinity || elapsedSinceTap < item.requireLongPauseMs)
      ) {
        return false;
      }
      if (
        item.temperaments &&
        !item.temperaments.includes(input.personality.temperament)
      ) {
        return false;
      }
      if (!wantsToSpeak && !item.visualOnly) return false;
      return true;
    });

    if (eligible.length === 0) {
      eligible = pool.filter((item) => {
        if (!wantsToSpeak && !item.visualOnly) return false;
        return !item.minStreak || this.rapidStreak >= item.minStreak;
      });
    }

    if (eligible.length === 0) {
      eligible = pool.filter((item) => item.visualOnly || !item.minStreak);
    }

    // Prioriza candidatos da faixa exata de streak antes dos genéricos
    const streakMatched = eligible.filter(
      (item) =>
        !item.visualOnly &&
        ((item.minStreak && this.rapidStreak >= item.minStreak) ||
          item.requireLongPauseMs)
    );
    const workingPool =
      wantsToSpeak && streakMatched.length > 0 ? streakMatched : eligible;

    const nonRecent = workingPool.filter(
      (item) => !this.recentIds.includes(item.id)
    );
    const candidates = nonRecent.length > 0 ? nonRecent : workingPool;

    const visualCandidates = candidates.filter((c) => c.visualOnly);
    const spokenCandidates = candidates.filter((c) => !c.visualOnly);
    const pickedPool = !wantsToSpeak
      ? visualCandidates.length > 0
        ? visualCandidates
        : candidates
      : spokenCandidates.length > 0
        ? spokenCandidates
        : candidates;

    const picked =
      pickedPool[Math.floor(Math.random() * pickedPool.length)] ??
      candidates[0] ??
      pool[pool.length - 1];

    this.lastCandidateId = picked.id;
    this.recentIds = [...this.recentIds.slice(-11), picked.id];

    const isVisualOnly = Boolean(picked.visualOnly) || !wantsToSpeak;
    if (isVisualOnly) {
      return {
        id: `${picked.id}-${now}`,
        region: input.region,
        expression: picked.expression,
        animation: picked.animation,
        visualOnly: true,
        streakCount: this.rapidStreak,
        durationMs: 2200,
      };
    }

    const contextLine =
      this.rapidStreak === 1 && Math.random() < 0.25
        ? getContextualLine(input.outfitId, input.skinId, input.region)
        : null;

    const linePool = picked.lines ?? ['Oi! Tô bem aqui com você.'];
    const freshLines = linePool.filter(
      (line) => !this.recentLines.includes(line)
    );
    const selectableLines = freshLines.length > 0 ? freshLines : linePool;

    const chosenLine =
      contextLine && !this.recentLines.includes(contextLine)
        ? contextLine
        : selectableLines[Math.floor(Math.random() * selectableLines.length)] ??
          selectableLines[0];

    this.recentLines = [...this.recentLines.slice(-9), chosenLine];

    const cleanName = input.personality.userName.trim();
    const formattedName = cleanName ? `, ${cleanName}` : '';
    const finalText = chosenLine.replace(/\{name\}/g, formattedName);

    this.lastSpeechAt = now;

    return {
      id: `${picked.id}-${now}`,
      region: input.region,
      expression: picked.expression,
      animation: picked.animation,
      visualOnly: false,
      streakCount: this.rapidStreak,
      durationMs: Math.max(4200, Math.min(6800, 2600 + finalText.length * 42)),
      text: finalText,
      speechText: finalText,
    };
  }
}

export const touchInteractionEngine = new TouchInteractionEngine();
