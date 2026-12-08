import { resolveAvatarAsset } from '../../core/avatarEngine';
import type {
  CharacterAnimationState,
  ExpressionId,
  OutfitId,
  OutfitVariationId,
} from '../../types/mina';
import type {
  CharacterRenderConfig,
  CharacterRenderer,
  CharacterRenderSnapshot,
} from '../CharacterRenderer';

/**
 * Adaptador estrutural preparado para futura integração com Live2D Cubism.
 * Nesta versão, mantém a interface compatível sem carregar runtime externo pesado.
 */
export class Live2DRenderer implements CharacterRenderer {
  readonly id = 'live2d' as const;
  readonly label = 'Live2D Articulado';
  readonly description =
    'Adaptador preparado para futuros modelos articulados Live2D sem alterar a interface.';
  readonly supported = false;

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

  getSnapshot(): CharacterRenderSnapshot {
    const resolved = resolveAvatarAsset(
      this.config.appearance,
      this.config.framing,
      this.config.expression
    );
    return {
      ...this.config,
      engine: this.id,
      supported: this.supported,
      assetSrc: resolved.src,
      assetAlt: resolved.alt,
      removeSolidBackdrop: resolved.outfit.removeSolidBackdrop,
      kind: resolved.outfit.kind,
    };
  }

  destroy(): void {
    // Reservado para liberação futura de canvas Live2D
  }
}
