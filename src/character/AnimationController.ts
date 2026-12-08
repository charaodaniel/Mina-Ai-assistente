import { eventBus } from '../core/eventBus';
import type { CharacterAnimationState, CharacterQuality } from '../types/mina';

export interface AnimationMeta {
  id: CharacterAnimationState;
  label: string;
  description: string;
  className: string;
}

export const ANIMATION_CATALOG: Record<CharacterAnimationState, AnimationMeta> = {
  idle: {
    id: 'idle',
    label: 'Repouso',
    description: 'Respiração natural e presença tranquila no quarto virtual.',
    className: 'mina-breathing',
  },
  talking: {
    id: 'talking',
    label: 'Conversando',
    description: 'Movimento expressivo suave enquanto a Mina responde.',
    className: 'mina-talking',
  },
  thinking: {
    id: 'thinking',
    label: 'Pensando',
    description: 'Leve oscilação reflexiva enquanto aguarda a resposta.',
    className: 'mina-thinking',
  },
  greeting: {
    id: 'greeting',
    label: 'Saudação',
    description: 'Entrada acolhedora quando a Mina aparece em cena.',
    className: 'mina-entrance',
  },
  reaction: {
    id: 'reaction',
    label: 'Reação',
    description: 'Ênfase breve ao perceber mudança repentina de contexto.',
    className: 'mina-reaction',
  },
  transition: {
    id: 'transition',
    label: 'Transição',
    description: 'Troca fluida entre aparências, roupas ou expressões.',
    className: 'mina-transition',
  },
};

export function resolveAnimationClass(
  animation: CharacterAnimationState,
  options: {
    ambientMotion: boolean;
    reducedMotion: boolean;
    characterQuality: CharacterQuality;
    isVisible: boolean;
  }
): string {
  if (
    options.reducedMotion ||
    !options.ambientMotion ||
    options.characterQuality === 'eco' ||
    !options.isVisible
  ) {
    return '';
  }

  return ANIMATION_CATALOG[animation]?.className ?? 'mina-breathing';
}

export class AnimationController {
  private currentAnimation: CharacterAnimationState = 'idle';

  getAnimation(): CharacterAnimationState {
    return this.currentAnimation;
  }

  setAnimation(animation: CharacterAnimationState): void {
    if (this.currentAnimation === animation) return;
    this.currentAnimation = animation;
    eventBus.emit('character:animation', { animation });
  }
}
