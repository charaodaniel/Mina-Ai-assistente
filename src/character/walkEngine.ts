import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CharacterAnimationState,
  CharacterPosition,
  CharacterQuality,
  InteractionState,
  PersonalityTemperament,
  TouchImpulse,
} from '../types/mina';

export interface WalkEngineOptions {
  enabled: boolean;
  isDrawerSection: boolean;
  isWideDrawer?: boolean;
  isCodeMonitor?: boolean;
  isMonitorExpanded?: boolean;
  characterPosition: CharacterPosition;
  framing: 'full' | 'portrait';
  interactionState: InteractionState;
  activeAnimation: CharacterAnimationState;
  characterQuality: CharacterQuality;
  reducedMotion: boolean;
  temperament?: PersonalityTemperament;
  touchImpulse?: TouchImpulse | null;
}

export interface CharacterWalkState {
  walkTranslateX: number;
  walkProgress: number; // 0.0 (parada) a 1.0 (em passo pleno)
  walkStridePhase: number; // Ciclo contínuo de passo para braços/pernas/cabeça
  facing: 1 | -1; // 1 = olhando para a direita, -1 = olhando para a esquerda
  isWalking: boolean;
  triggerWalkNow: (customTargetX?: number) => void;
  stopWalking: () => void;
}

/**
 * Calcula a faixa segura de deslocamento horizontal (em pixels) para Mina passear
 * pelo cenário sem colidir com gavetas, painel de código ou bordas da tela.
 */
function getSafeWalkBounds(
  screenWidth: number,
  isDrawerSection: boolean,
  isWideDrawer: boolean,
  isCodeMonitor: boolean,
  isMonitorExpanded: boolean,
  position: CharacterPosition
): { minX: number; maxX: number } {
  if (isCodeMonitor && isMonitorExpanded) {
    return { minX: 0, maxX: 0 };
  }

  // Em telas compactas (mobile)
  if (screenWidth < 640) {
    if (isDrawerSection) {
      return { minX: -20, maxX: 20 };
    }
    return { minX: -65, maxX: 65 };
  }

  // Em tablets
  if (screenWidth < 1024) {
    if (isDrawerSection) {
      return { minX: -40, maxX: 40 };
    }
    return { minX: -140, maxX: 140 };
  }

  // Em telas amplas (desktop)
  if (isDrawerSection) {
    // Quando a gaveta lateral está aberta no desktop, Mina já fica posicionada à direita
    return { minX: -55, maxX: 55 };
  }

  // Na tela inicial (quarto completo)
  if (position === 'left') {
    return { minX: -60, maxX: 180 };
  }
  if (position === 'right') {
    return { minX: -180, maxX: 60 };
  }

  // Posição central padrão: explora quase todo o quarto
  return { minX: -220, maxX: 220 };
}

/**
 * Hook que orquestra a inteligência de movimentação e passos da Mina.
 *
 * Mina permanece alguns segundos parada observando a sala (respirando, olhando em volta),
 * depois decide passear tranquilamente até outro canto do quarto, movendo os braços,
 * flexionando pernas e joelhos, balançando o corpo e inclinando a cabeça.
 *
 * Ao interagir com o usuário (chat, voz, toque), ela desacelera suavemente,
 * para onde estiver e volta o olhar diretamente para quem está com ela.
 */
export function useCharacterWalk({
  enabled,
  isDrawerSection,
  isWideDrawer = false,
  isCodeMonitor = false,
  isMonitorExpanded = false,
  characterPosition,
  framing,
  interactionState,
  activeAnimation,
  characterQuality,
  reducedMotion,
  temperament = 'warm',
  touchImpulse = null,
}: WalkEngineOptions): CharacterWalkState {
  const [walkState, setWalkState] = useState<{
    x: number;
    progress: number;
    stridePhase: number;
    facing: 1 | -1;
    isWalking: boolean;
  }>({
    x: 0,
    progress: 0,
    stridePhase: 0,
    facing: 1,
    isWalking: false,
  });

  const stateRef = useRef(walkState);
  stateRef.current = walkState;

  // Parâmetros vivos de destino e temporização
  const internalRef = useRef({
    currentX: 0,
    targetX: 0,
    currentProgress: 0,
    stridePhase: 0,
    facing: 1 as 1 | -1,
    mode: 'idle' as 'idle' | 'walking' | 'turning',
    idleTimer: 5.5, // segundos até a próxima caminhada
    walkSpeed: 48, // pixels por segundo
    stepCadence: 4.8, // velocidade do ciclo de passadas (rad/s)
    lastTimestamp: 0,
    manualWalkRequested: false,
  });

  // Ajusta velocidade e cadência conforme o temperamento
  useEffect(() => {
    const internal = internalRef.current;
    if (temperament === 'playful') {
      internal.walkSpeed = 58;
      internal.stepCadence = 5.4;
    } else if (temperament === 'calm') {
      internal.walkSpeed = 38;
      internal.stepCadence = 4.2;
    } else {
      internal.walkSpeed = 46;
      internal.stepCadence = 4.8;
    }
  }, [temperament]);

  const canWalk =
    enabled &&
    !reducedMotion &&
    characterQuality !== 'eco' &&
    framing === 'full' &&
    !(isCodeMonitor && isMonitorExpanded);

  const isUserBusyWithMina =
    interactionState !== 'idle' ||
    (activeAnimation !== 'idle' && activeAnimation !== 'transition');

  // Gatilho para iniciar caminhada imediatamente (ex: comando de voz ou botão de atividades)
  const triggerWalkNow = useCallback((customTargetX?: number) => {
    const internal = internalRef.current;
    const screenWidth = typeof window !== 'undefined' ? window.innerWidth : 1200;
    const bounds = getSafeWalkBounds(
      screenWidth,
      isDrawerSection,
      isWideDrawer,
      isCodeMonitor,
      isMonitorExpanded,
      characterPosition
    );

    let nextTarget = customTargetX;
    if (typeof nextTarget !== 'number') {
      // Escolhe um ponto longe do ponto atual
      const candidates = [bounds.minX * 0.8, bounds.maxX * 0.8, 0];
      const filtered = candidates.filter(
        (c) => Math.abs(c - internal.currentX) > 60
      );
      nextTarget =
        filtered.length > 0
          ? filtered[Math.floor(Math.random() * filtered.length)]
          : bounds.maxX * 0.6;
    }

    internal.targetX = Math.max(bounds.minX, Math.min(bounds.maxX, nextTarget));
    internal.facing = internal.targetX >= internal.currentX ? 1 : -1;
    internal.mode = 'walking';
    internal.idleTimer = 0;
    internal.manualWalkRequested = true;
  }, [
    isDrawerSection,
    isWideDrawer,
    isCodeMonitor,
    isMonitorExpanded,
    characterPosition,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onTrigger = (e: Event) => {
      const ce = e as CustomEvent<{ targetX?: number }>;
      triggerWalkNow(ce.detail?.targetX);
    };
    window.addEventListener('mina:walk:trigger', onTrigger);
    return () => {
      window.removeEventListener('mina:walk:trigger', onTrigger);
    };
  }, [triggerWalkNow]);

  const stopWalking = useCallback(() => {
    const internal = internalRef.current;
    internal.mode = 'idle';
    internal.targetX = internal.currentX;
    internal.idleTimer = 8.0;
  }, []);

  // Interrupção com toque ou fala do usuário
  useEffect(() => {
    if (isUserBusyWithMina || touchImpulse) {
      const internal = internalRef.current;
      internal.mode = 'idle';
      internal.targetX = internal.currentX;
      internal.idleTimer = 8.0;
      // Ao conversar, volta o olhar amigavelmente para frente/direita
      internal.facing = 1;
    }
  }, [isUserBusyWithMina, touchImpulse]);

  useEffect(() => {
    let rafId = 0;
    internalRef.current.lastTimestamp = performance.now();

    const loop = (now: number) => {
      const internal = internalRef.current;
      const dt = Math.min(0.05, Math.max(0.001, (now - internal.lastTimestamp) / 1000));
      internal.lastTimestamp = now;

      const screenWidth =
        typeof window !== 'undefined' ? window.innerWidth : 1200;
      const bounds = getSafeWalkBounds(
        screenWidth,
        isDrawerSection,
        isWideDrawer,
        isCodeMonitor,
        isMonitorExpanded,
        characterPosition
      );

      // Garante que a posição atual respeite os limites seguros caso a tela seja redimensionada
      if (internal.currentX < bounds.minX) {
        internal.currentX += (bounds.minX - internal.currentX) * Math.min(1, dt * 5);
      } else if (internal.currentX > bounds.maxX) {
        internal.currentX += (bounds.maxX - internal.currentX) * Math.min(1, dt * 5);
      }

      const activeCanWalk = canWalk && !isUserBusyWithMina;

      if (!activeCanWalk) {
        // Desacelera passo suavemente até parar
        internal.currentProgress = Math.max(
          0,
          internal.currentProgress - dt * 3.5
        );
        internal.mode = 'idle';
      } else {
        if (internal.mode === 'idle') {
          // Desacelera caso ainda houvesse inércia
          internal.currentProgress = Math.max(
            0,
            internal.currentProgress - dt * 3.2
          );

          internal.idleTimer -= dt;
          if (internal.idleTimer <= 0) {
            // Escolhe novo destino aleatório com folga
            const range = bounds.maxX - bounds.minX;
            if (range > 60) {
              // Sorteia um novo ponto a pelo menos 55px de distância
              let candidate = 0;
              let attempts = 0;
              do {
                candidate =
                  bounds.minX + Math.random() * (bounds.maxX - bounds.minX);
                attempts += 1;
              } while (
                Math.abs(candidate - internal.currentX) < 55 &&
                attempts < 8
              );

              internal.targetX = candidate;
              const newFacing: 1 | -1 =
                internal.targetX >= internal.currentX ? 1 : -1;

              if (newFacing !== internal.facing) {
                // Pequena pausa de transição para virar o corpo
                internal.facing = newFacing;
                internal.mode = 'turning';
                internal.idleTimer = 0.35; // 350ms para virar antes de dar o primeiro passo
              } else {
                internal.mode = 'walking';
              }
            } else {
              internal.idleTimer = 6.0;
            }
          }
        } else if (internal.mode === 'turning') {
          internal.currentProgress = Math.max(
            0,
            internal.currentProgress - dt * 4.0
          );
          internal.idleTimer -= dt;
          if (internal.idleTimer <= 0) {
            internal.mode = 'walking';
          }
        } else if (internal.mode === 'walking') {
          const dist = internal.targetX - internal.currentX;
          const absDist = Math.abs(dist);

          if (absDist <= 3.5) {
            // Chegou ao destino
            internal.currentX = internal.targetX;
            internal.mode = 'idle';
            // Permanece parada entre 6 e 13 segundos antes do próximo passeio
            internal.idleTimer = 6.0 + Math.random() * 7.0;
          } else {
            // Acelera / desacelera suavemente nas extremidades (ease-in-out de passo)
            const approachDecel = Math.min(1, absDist / 28);
            const targetProg = Math.max(0.4, approachDecel);
            internal.currentProgress +=
              (targetProg - internal.currentProgress) * Math.min(1, dt * 4.5);

            const moveStep =
              Math.sign(dist) *
              internal.walkSpeed *
              internal.currentProgress *
              dt;

            // Não ultrapassar o destino
            if (Math.abs(moveStep) >= absDist) {
              internal.currentX = internal.targetX;
              internal.mode = 'idle';
              internal.idleTimer = 6.0 + Math.random() * 7.0;
            } else {
              internal.currentX += moveStep;
            }

            // Avança a fase de passos (movimenta pernas, braços, bobbing do tronco e cabeça)
            internal.stridePhase +=
              internal.stepCadence * internal.currentProgress * dt;
          }
        }
      }

      // Atualiza o estado de renderização somente se houve alteração perceptível
      const isActuallyWalking = internal.currentProgress > 0.05;
      const current = stateRef.current;
      const dxChange = Math.abs(current.x - internal.currentX);
      const progChange = Math.abs(current.progress - internal.currentProgress);
      const facingChange = current.facing !== internal.facing;
      const walkBoolChange = current.isWalking !== isActuallyWalking;

      if (
        dxChange > 0.3 ||
        progChange > 0.015 ||
        facingChange ||
        walkBoolChange ||
        isActuallyWalking
      ) {
        setWalkState({
          x: Math.round(internal.currentX * 10) / 10,
          progress: Math.round(internal.currentProgress * 100) / 100,
          stridePhase: internal.stridePhase,
          facing: internal.facing,
          isWalking: isActuallyWalking,
        });
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [
    canWalk,
    isUserBusyWithMina,
    isDrawerSection,
    isWideDrawer,
    isCodeMonitor,
    isMonitorExpanded,
    characterPosition,
  ]);

  return {
    walkTranslateX: walkState.x,
    walkProgress: walkState.progress,
    walkStridePhase: walkState.stridePhase,
    facing: walkState.facing,
    isWalking: walkState.isWalking,
    triggerWalkNow,
    stopWalking,
  };
}

export function requestMinaWalk(customTargetX?: number): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('mina:walk:trigger', { detail: { targetX: customTargetX } })
  );
}
