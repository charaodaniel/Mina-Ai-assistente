import type {
  AccessoryId,
  CharacterAnimationState,
  ExpressionId,
  InteractionState,
  OutfitId,
  OutfitVariationId,
  PoseMode,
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
  interactionState?: InteractionState;
  poseMode?: PoseMode;
}

export interface CharacterRenderSnapshot extends CharacterRenderConfig {
  engine: RendererEngineId;
  supported: boolean;
  assetSrc: string;
  assetAlt: string;
  removeSolidBackdrop: boolean;
  kind: 'sprite' | 'scene' | 'led-matrix';
  isMomentPose?: boolean;
  momentPoseSrc?: string;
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
