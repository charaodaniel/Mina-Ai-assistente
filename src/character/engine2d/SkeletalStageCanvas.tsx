import { useEffect, useRef } from 'react';
import type { LipSyncMouthState } from '../../lip-sync/LipSyncEngine';
import type {
  CharacterAnimationState,
  ExpressionId,
  InteractionState,
} from '../../types/mina';
import { exposeMinaGlobalAPI, sharedMinaController } from './MinaController';

interface SkeletalStageCanvasProps {
  activeExpression: ExpressionId;
  activeAnimation: CharacterAnimationState;
  interactionState: InteractionState;
  speechAmplitude?: number;
  mouthState?: LipSyncMouthState;
  reducedMotion: boolean;
  isPausedForStudio?: boolean;
}

function resolveStageClipId(
  activeAnimation: CharacterAnimationState,
  interactionState: InteractionState
): string {
  if (interactionState === 'speaking' || activeAnimation === 'talking') {
    return 'talking';
  }
  if (interactionState === 'thinking' || activeAnimation === 'thinking') {
    return 'thinking';
  }
  if (activeAnimation === 'greeting') {
    return 'wave';
  }
  if (activeAnimation === 'reaction') {
    return 'happyJump';
  }
  return 'idle';
}

export function SkeletalStageCanvas({
  activeExpression,
  activeAnimation,
  interactionState,
  speechAmplitude = 0,
  mouthState = 'closed',
  reducedMotion,
  isPausedForStudio = false,
}: SkeletalStageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastMappedClipRef = useRef<string | null>(null);

  useEffect(() => {
    exposeMinaGlobalAPI(sharedMinaController);
  }, []);

  useEffect(() => {
    if (isPausedForStudio) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (!sharedMinaController.assets.hasAnyCustomImage()) {
      void sharedMinaController.loadDelicateCutoutPreset();
    }

    sharedMinaController.attachCanvas(canvas, {
      transparentStage: true,
      showSkeleton: false,
    });
    sharedMinaController.animator.setNaturalLifeEnabled(!reducedMotion);
    sharedMinaController.setExpression(activeExpression);

    return () => {
      sharedMinaController.detachCanvas();
    };
  }, [isPausedForStudio]);

  useEffect(() => {
    if (isPausedForStudio) return;
    sharedMinaController.animator.setNaturalLifeEnabled(!reducedMotion);
  }, [reducedMotion, isPausedForStudio]);

  useEffect(() => {
    if (isPausedForStudio) return;
    sharedMinaController.setExpression(activeExpression);
  }, [activeExpression, isPausedForStudio]);

  useEffect(() => {
    if (isPausedForStudio) return;
    const nextClip = resolveStageClipId(activeAnimation, interactionState);
    if (lastMappedClipRef.current !== nextClip) {
      lastMappedClipRef.current = nextClip;
      sharedMinaController.playAnimation(nextClip, 0.28);
    }
  }, [activeAnimation, interactionState, isPausedForStudio]);

  useEffect(() => {
    if (isPausedForStudio) return;
    if (interactionState === 'speaking') {
      const mouthBoost =
        mouthState === 'open'
          ? Math.max(0.62, speechAmplitude)
          : mouthState === 'medium'
            ? Math.max(0.36, speechAmplitude)
            : mouthState === 'small'
              ? Math.max(0.18, speechAmplitude)
              : speechAmplitude;
      sharedMinaController.setMouthOpen(mouthBoost);
    } else {
      sharedMinaController.setMouthOpen(0);
    }
  }, [interactionState, speechAmplitude, mouthState, isPausedForStudio]);

  return (
    <canvas
      ref={canvasRef}
      data-mina-hit-target="true"
      aria-label="Mina 2.5D Articulada no Palco"
      className="h-full w-full pointer-events-none"
    />
  );
}
