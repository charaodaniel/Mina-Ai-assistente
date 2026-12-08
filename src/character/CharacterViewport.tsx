import { useEffect, useMemo, useRef, useState } from 'react';
import { CharacterSprite } from '../components/CharacterSprite';
import { MinaLedMatrix } from '../components/MinaLedMatrix';
import { EXPRESSIONS_CATALOG } from '../core/expressionsManager';
import type { LipSyncMouthState } from '../lip-sync/LipSyncEngine';
import type {
  AppearanceSettings,
  CharacterAnimationState,
  CharacterQuality,
  ExpressionId,
  InteractionState,
} from '../types/mina';
import { resolveAnimationClass } from './AnimationController';
import { CharacterController } from './CharacterController';

interface CharacterViewportProps {
  appearance: AppearanceSettings;
  activeExpression: ExpressionId;
  activeAnimation: CharacterAnimationState;
  interactionState: InteractionState;
  reducedMotion: boolean;
  characterQuality: CharacterQuality;
  isDrawerSection: boolean;
  isWideDrawer?: boolean;
  speechAmplitude?: number;
  mouthState?: LipSyncMouthState;
}

const SCALE_MAP = {
  compact: 0.9,
  normal: 1,
  large: 1.09,
} as const;

const INTENSITY_MAP = {
  subtle: 0.55,
  normal: 1,
  expressive: 1.35,
} as const;

export function CharacterViewport({
  appearance,
  activeExpression,
  activeAnimation,
  interactionState,
  reducedMotion,
  characterQuality,
  isDrawerSection,
  isWideDrawer = false,
  speechAmplitude = 0,
  mouthState = 'closed',
}: CharacterViewportProps) {
  const controllerRef = useRef<CharacterController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new CharacterController(appearance.rendererEngine);
  }

  const [isTabVisible, setIsTabVisible] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.visibilityState !== 'hidden' : true
  );

  useEffect(() => {
    const onVisChange = () => {
      setIsTabVisible(document.visibilityState !== 'hidden');
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, []);

  useEffect(() => {
    return () => {
      controllerRef.current?.destroy();
    };
  }, []);

  const snapshot = useMemo(() => {
    const ctrl = controllerRef.current!;
    const config = {
      appearance: appearance.outfitId,
      outfit: appearance.outfitVariationId,
      accessories: appearance.accessories,
      skin: appearance.skinId,
      framing: appearance.framing,
      expression: activeExpression,
      animation: activeAnimation,
    };
    ctrl.switchEngine(appearance.rendererEngine, config);
    return ctrl.syncConfig(config);
  }, [
    appearance.outfitId,
    appearance.outfitVariationId,
    appearance.accessories,
    appearance.skinId,
    appearance.framing,
    appearance.rendererEngine,
    activeExpression,
    activeAnimation,
  ]);

  const expressionMeta = EXPRESSIONS_CATALOG[activeExpression];
  const isPortrait = appearance.framing === 'portrait';
  const isLedMatrix = snapshot.kind === 'led-matrix';

  const animationClass = resolveAnimationClass(activeAnimation, {
    ambientMotion: appearance.ambientMotion,
    reducedMotion,
    characterQuality,
    isVisible: isTabVisible,
  });

  const userScale = SCALE_MAP[appearance.characterScale] ?? 1;
  const intensity = INTENSITY_MAP[appearance.animationIntensity] ?? 1;
  const lipLiftY =
    !reducedMotion && interactionState === 'speaking'
      ? -Math.round(speechAmplitude * 4 * intensity)
      : 0;
  const lipScaleBoost =
    !reducedMotion && interactionState === 'speaking'
      ? speechAmplitude * 0.015 * intensity
      : 0;

  const combinedScale =
    userScale *
    (reducedMotion ? 1 : 1 + (expressionMeta.scale - 1) * intensity + lipScaleBoost);
  const combinedTranslateY = reducedMotion
    ? 0
    : expressionMeta.translateY * intensity + lipLiftY;
  const combinedRotate = reducedMotion
    ? 0
    : expressionMeta.rotateDeg * intensity;

  const positionClass =
    isDrawerSection
      ? 'justify-center'
      : appearance.characterPosition === 'left'
        ? 'justify-center lg:justify-start'
        : appearance.characterPosition === 'right'
          ? 'justify-center lg:justify-end'
          : 'justify-center';

  const drawerPaddingClass = !isDrawerSection
    ? 'opacity-100 px-3 lg:px-[240px]'
    : isWideDrawer
      ? 'opacity-30 sm:opacity-45 lg:opacity-100 lg:pl-[560px] xl:pl-[640px] lg:pr-[236px] xl:pr-[252px]'
      : 'opacity-30 sm:opacity-45 lg:opacity-100 lg:pl-[410px] xl:pl-[470px] lg:pr-[236px] xl:pr-[252px]';

  return (
    <div
      aria-label="Personagem Mina"
      className={`pointer-events-none fixed inset-0 z-10 flex items-end ${positionClass} pt-[68px] pb-[138px] lg:pt-[76px] lg:pb-[84px] transition-all duration-500 ease-out ${drawerPaddingClass}`}
    >
      <div
        key={`${appearance.outfitId}-${appearance.outfitVariationId}-${appearance.framing}`}
        className={`relative flex h-full w-full items-end ${positionClass} ${
          !reducedMotion ? 'mina-entrance' : ''
        }`}
      >
        <div
          className={`relative flex h-full w-full items-end ${positionClass} ${
            !isLedMatrix ? animationClass : ''
          }`}
        >
          {isLedMatrix ? (
            <div className="pointer-events-auto mb-3 sm:mb-6 w-full max-w-[460px] px-2">
              <MinaLedMatrix
                expression={activeExpression}
                interactionState={interactionState}
                speechAmplitude={speechAmplitude}
                mouthState={mouthState}
                ambientMotion={
                  appearance.ambientMotion &&
                  !reducedMotion &&
                  characterQuality !== 'eco'
                }
              />
            </div>
          ) : (
            <div
              className="relative flex h-full w-full items-end justify-center origin-bottom transition-all duration-300 ease-out"
              style={{
                transform: `translate3d(0, ${combinedTranslateY}px, 0) scale(${combinedScale}) rotate(${combinedRotate}deg)`,
                filter: `brightness(${expressionMeta.brightness})`,
              }}
            >
              {snapshot.kind === 'scene' ? (
                <div
                  className="mb-2 overflow-hidden rounded-3xl border border-[#C4A7FF]/28 bg-[#120D24]/60 shadow-[0_24px_70px_rgba(8,5,18,0.85)] aspect-square shrink-0"
                  style={{
                    width: 'min(100%, 500px, calc(100dvh - 220px))',
                  }}
                >
                  <CharacterSprite
                    src={snapshot.assetSrc}
                    alt={snapshot.assetAlt}
                    removeSolidBackdrop={false}
                    isPortrait={isPortrait}
                    variant="scene"
                    className="h-full w-full"
                  />
                </div>
              ) : (
                <div
                  className={`relative flex items-end justify-center overflow-hidden h-full w-full ${
                    isPortrait
                      ? 'max-h-[min(680px,100%)] max-w-[min(440px,100%)]'
                      : 'max-h-[min(760px,100%)] max-w-[min(520px,100%)]'
                  }`}
                >
                  <CharacterSprite
                    src={snapshot.assetSrc}
                    alt={snapshot.assetAlt}
                    removeSolidBackdrop={snapshot.removeSolidBackdrop}
                    isPortrait={isPortrait}
                    variant="sprite"
                    className="h-full w-full"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
