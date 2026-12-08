import type {
  AccessoryId,
  CharacterAnimationState,
  ExpressionId,
  OutfitId,
  OutfitVariationId,
  RendererEngineId,
  SkinId,
} from '../types/mina';

export interface CharacterRenderConfig {
  appearance: OutfitId;
  outfit: OutfitVariationId;
  accessories: AccessoryId[];
  skin: SkinId;
  framing: 'full' | 'portrait';
  expression: ExpressionId;
  animation: CharacterAnimationState;
}

export interface CharacterRenderSnapshot extends CharacterRenderConfig {
  engine: RendererEngineId;
  supported: boolean;
  assetSrc: string;
  assetAlt: string;
  removeSolidBackdrop: boolean;
  kind: 'sprite' | 'scene' | 'led-matrix';
}

export interface CharacterRenderer {
  readonly id: RendererEngineId;
  readonly label: string;
  readonly description: string;
  readonly supported: boolean;

  load(config: CharacterRenderConfig): void;
  setExpression(expression: ExpressionId): void;
  setAnimation(animation: CharacterAnimationState): void;
  setAppearance(appearance: OutfitId, framing?: 'full' | 'portrait'): void;
  setOutfit(outfit: OutfitVariationId): void;
  setAccessories?(accessories: AccessoryId[]): void;
  setSkin?(skin: SkinId): void;
  getSnapshot(): CharacterRenderSnapshot;
  destroy(): void;
}
