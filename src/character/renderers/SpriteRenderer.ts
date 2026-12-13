import { resolveAvatarAsset } from '../../core/avatarEngine';
import type {
  AccessoryId,
  CharacterAnimationState,
  ExpressionId,
  OutfitId,
  OutfitVariationId,
  SkinId,
} from '../../types/mina';
import type {
  CharacterRenderConfig,
  CharacterRenderer,
  CharacterRenderSnapshot,
} from '../CharacterRenderer';

export class SpriteRenderer implements CharacterRenderer {
  readonly id = '2d' as const;
  readonly label = 'Renderização 2D (Sprites)';
  readonly description =
    'Mecanismo leve ativo com sprites oficiais da Mina, remoção de fundo e transições suaves.';
  readonly supported = true;

  private config: CharacterRenderConfig = {
    appearance: 'delicate',
    outfit: 'default',
    accessories: ['x-clips', 'cherry-blossom'],
    skin: 'base',
    framing: 'full',
    expression: 'smiling',
    animation: 'idle',
  };

  load(config: CharacterRenderConfig): void {
    this.config = { ...config };
  }

  setExpression(expression: ExpressionId): void {
    this.config = { ...this.config, expression };
  }

  setAnimation(animation: CharacterAnimationState): void {
    this.config = { ...this.config, animation };
  }

  setAppearance(appearance: OutfitId, framing?: 'full' | 'portrait'): void {
    this.config = {
      ...this.config,
      appearance,
      framing: framing ?? this.config.framing,
    };
  }

  setOutfit(outfit: OutfitVariationId): void {
    this.config = { ...this.config, outfit };
  }

  setAccessories(accessories: AccessoryId[]): void {
    this.config = { ...this.config, accessories: [...accessories] };
  }

  setSkin(skin: SkinId): void {
    this.config = { ...this.config, skin };
  }

  getSnapshot(): CharacterRenderSnapshot {
    const resolved = resolveAvatarAsset(
      this.config.appearance,
      this.config.framing,
      this.config.expression,
      {
        animation: this.config.animation,
        interactionState: this.config.interactionState,
        poseMode: this.config.poseMode,
      }
    );

    return {
      ...this.config,
      engine: this.id,
      supported: this.supported,
      assetSrc: resolved.src,
      assetAlt: resolved.alt,
      removeSolidBackdrop: resolved.outfit.removeSolidBackdrop,
      kind: resolved.outfit.kind,
      isMomentPose: resolved.isMomentPose,
      momentPoseSrc: resolved.momentPoseSrc,
    };
  }

  destroy(): void {
    // Sprites React/Canvas são limpos automaticamente pelo ciclo de vida do componente
  }
}
