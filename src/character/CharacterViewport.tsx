import { useEffect, useMemo, useRef, useState } from 'react';
import { CharacterSprite, preloadCharacterCutout } from '../components/CharacterSprite';
import { MinaLedMatrix } from '../components/MinaLedMatrix';
import { EXPRESSIONS_CATALOG } from '../core/expressionsManager';
import type { LipSyncMouthState } from '../lip-sync/LipSyncEngine';
import { SkeletalStageCanvas } from './engine2d/SkeletalStageCanvas';
import type {
  AppearanceSettings,
  CharacterAnimationState,
  CharacterQuality,
  ExpressionId,
  IdleBodyState,
  InteractionState,
  ListeningMicroState,
  PersonalityTemperament,
  TouchImpulse,
} from '../types/mina';
import { resolveAnimationClass } from './AnimationController';
import { CharacterController } from './CharacterController';
import {
  getIdleStateDurationMs,
  IDLE_BODY_STATES,
  pickNextIdleBodyState,
} from './idleBodyEngine';
import {
  getListeningMicroDurationMs,
  LISTENING_MICRO_STATES,
  pickNextListeningMicroState,
} from './listeningMicroEngine';
import { useCharacterWalk } from './walkEngine';

interface CharacterViewportProps {
  appearance: AppearanceSettings;
  activeExpression: ExpressionId;
  activeAnimation: CharacterAnimationState;
  interactionState: InteractionState;
  temperament?: PersonalityTemperament;
  reducedMotion: boolean;
  characterQuality: CharacterQuality;
  isDrawerSection: boolean;
  isWideDrawer?: boolean;
  isCodeMonitor?: boolean;
  isMonitorExpanded?: boolean;
  speechAmplitude?: number;
  listeningAudioLevel?: number;
  mouthState?: LipSyncMouthState;
  touchImpulse?: TouchImpulse | null;
  useSkeletal25DStage?: boolean;
  isAnimStudioOpen?: boolean;
  roomPanOffsetPx?: number;
  isPanningRoom?: boolean;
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
  temperament = 'warm',
  reducedMotion,
  characterQuality,
  isDrawerSection,
  isWideDrawer = false,
  isCodeMonitor = false,
  isMonitorExpanded = false,
  speechAmplitude = 0,
  listeningAudioLevel = 0,
  mouthState = 'closed',
  touchImpulse = null,
  useSkeletal25DStage = false,
  isAnimStudioOpen = false,
  roomPanOffsetPx = 0,
  isPanningRoom = false,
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
      interactionState,
      poseMode: appearance.poseMode ?? 'auto',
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
    appearance.poseMode,
    activeExpression,
    activeAnimation,
    interactionState,
  ]);

  useEffect(() => {
    if (snapshot.momentPoseSrc && snapshot.removeSolidBackdrop) {
      preloadCharacterCutout(snapshot.momentPoseSrc);
    }
  }, [snapshot.momentPoseSrc, snapshot.removeSolidBackdrop]);

  const expressionMeta = EXPRESSIONS_CATALOG[activeExpression];
  const isPortrait = appearance.framing === 'portrait';
  const isLedMatrix = snapshot.kind === 'led-matrix';

  const canAnimateIdleStates =
    !isLedMatrix &&
    activeAnimation === 'idle' &&
    interactionState === 'idle' &&
    appearance.ambientMotion &&
    !reducedMotion &&
    characterQuality !== 'eco' &&
    isTabVisible;

  const [idleBodyPose, setIdleBodyPose] = useState<{
    state: IdleBodyState;
    sideBias: -1 | 1;
  }>({
    state: 'relaxed-stance',
    sideBias: 1,
  });

  useEffect(() => {
    if (!canAnimateIdleStates) {
      setIdleBodyPose((prev) =>
        prev.state === 'relaxed-stance'
          ? prev
          : { state: 'relaxed-stance', sideBias: prev.sideBias }
      );
      return;
    }

    let cancelled = false;
    let timerId = 0;

    const scheduleNext = (currentState: IdleBodyState) => {
      const waitMs = getIdleStateDurationMs(currentState);
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        const next = pickNextIdleBodyState({
          current: currentState,
          expression: activeExpression,
          temperament,
        });
        setIdleBodyPose(next);
        scheduleNext(next.state);
      }, waitMs);
    };

    scheduleNext(idleBodyPose.state);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [canAnimateIdleStates, activeExpression, temperament]);

  const canAnimateListeningStates =
    interactionState === 'listening' &&
    appearance.ambientMotion &&
    !reducedMotion &&
    characterQuality !== 'eco' &&
    isTabVisible;

  const listeningAudioRef = useRef(listeningAudioLevel);
  listeningAudioRef.current = listeningAudioLevel;
  const lastAudioNudgeAtRef = useRef(0);

  const [listeningMicroPose, setListeningMicroPose] = useState<{
    state: ListeningMicroState;
    sideBias: -1 | 1;
  }>({
    state: 'attentive-focus',
    sideBias: 1,
  });

  useEffect(() => {
    if (!canAnimateListeningStates) {
      setListeningMicroPose((prev) =>
        prev.state === 'attentive-focus'
          ? prev
          : { state: 'attentive-focus', sideBias: prev.sideBias }
      );
      return;
    }

    let cancelled = false;
    let timerId = 0;

    const initial = pickNextListeningMicroState({
      expression: activeExpression,
      temperament,
      audioLevel: listeningAudioRef.current,
    });
    setListeningMicroPose(initial);

    const scheduleNext = (currentState: ListeningMicroState) => {
      const waitMs = getListeningMicroDurationMs(
        currentState,
        listeningAudioRef.current
      );
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        const next = pickNextListeningMicroState({
          current: currentState,
          expression: activeExpression,
          temperament,
          audioLevel: listeningAudioRef.current,
        });
        setListeningMicroPose(next);
        scheduleNext(next.state);
      }, waitMs);
    };

    scheduleNext(initial.state);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [canAnimateListeningStates, activeExpression, temperament]);

  // Se o usuário começar a falar durante uma pausa pensativa, Mina reage assentindo suavemente
  useEffect(() => {
    if (!canAnimateListeningStates) return;
    if (listeningAudioLevel <= 0.16) return;
    if (listeningMicroPose.state !== 'thoughtful-pause') return;
    const now = Date.now();
    if (now - lastAudioNudgeAtRef.current < 1600) return;
    lastAudioNudgeAtRef.current = now;
    setListeningMicroPose((prev) => ({
      state: 'soft-nod',
      sideBias: prev.sideBias,
    }));
  }, [canAnimateListeningStates, listeningAudioLevel, listeningMicroPose.state]);

  const useLiveMesh =
    !isLedMatrix &&
    snapshot.kind === 'sprite' &&
    appearance.ambientMotion &&
    !reducedMotion &&
    characterQuality !== 'eco' &&
    isTabVisible;

  const animationClass = useLiveMesh
    ? ''
    : resolveAnimationClass(activeAnimation, {
        ambientMotion: appearance.ambientMotion,
        reducedMotion,
        characterQuality,
        isVisible: isTabVisible,
      });

  const canWalk =
    (appearance.walkAnimationEnabled ?? true) &&
    appearance.ambientMotion &&
    !reducedMotion &&
    characterQuality !== 'eco' &&
    isTabVisible &&
    !isLedMatrix &&
    snapshot.kind === 'sprite' &&
    appearance.framing === 'full';

  const walkState = useCharacterWalk({
    enabled: canWalk,
    isDrawerSection,
    isWideDrawer,
    isCodeMonitor,
    isMonitorExpanded,
    characterPosition: appearance.characterPosition,
    framing: appearance.framing,
    interactionState,
    activeAnimation,
    characterQuality,
    reducedMotion,
    temperament,
    touchImpulse,
  });

  const userScale = SCALE_MAP[appearance.characterScale] ?? 1;
  const intensity = INTENSITY_MAP[appearance.animationIntensity] ?? 1;
  const lipLiftY =
    !useLiveMesh && !reducedMotion && interactionState === 'speaking'
      ? -Math.round(speechAmplitude * 4 * intensity)
      : 0;
  const lipScaleBoost =
    !useLiveMesh && !reducedMotion && interactionState === 'speaking'
      ? speechAmplitude * 0.015 * intensity
      : 0;

  const idleSpec = canAnimateIdleStates
    ? IDLE_BODY_STATES[idleBodyPose.state]
    : IDLE_BODY_STATES['relaxed-stance'];
  const idleFactor = canAnimateIdleStates ? intensity * 0.65 : 0;

  const listenSpec = canAnimateListeningStates
    ? LISTENING_MICRO_STATES[listeningMicroPose.state]
    : LISTENING_MICRO_STATES['attentive-focus'];
  const listenFactor = canAnimateListeningStates && !isLedMatrix ? intensity * 0.72 : 0;
  const listenVoiceProximity =
    canAnimateListeningStates && !isLedMatrix
      ? Math.min(1, listeningAudioLevel) * 0.0045 * intensity
      : 0;

  const combinedScale =
    userScale *
    (reducedMotion
      ? 1
      : 1 +
        (expressionMeta.scale - 1) * intensity +
        lipScaleBoost +
        idleSpec.scaleDelta * idleFactor +
        listenSpec.scaleDelta * listenFactor +
        listenVoiceProximity);
  const combinedTranslateX = reducedMotion
    ? 0
    : idleSpec.translateXDelta * idleBodyPose.sideBias * idleFactor +
      listenSpec.translateXDelta * listeningMicroPose.sideBias * listenFactor;
  const combinedTranslateY = reducedMotion
    ? 0
    : expressionMeta.translateY * intensity +
      lipLiftY +
      idleSpec.translateYDelta * idleFactor +
      listenSpec.translateYDelta * listenFactor;
  const combinedRotate = reducedMotion
    ? 0
    : expressionMeta.rotateDeg * intensity +
      idleSpec.rotateDegDelta * idleBodyPose.sideBias * idleFactor +
      listenSpec.rotateDegDelta * listeningMicroPose.sideBias * listenFactor;
  const combinedBrightness =
    expressionMeta.brightness +
    (canAnimateListeningStates ? listenSpec.brightnessDelta * 0.65 : 0);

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
    : isCodeMonitor && isMonitorExpanded
      ? 'opacity-25 sm:opacity-30 lg:opacity-35 lg:pl-[780px] lg:pr-[236px] xl:pr-[252px]'
      : isCodeMonitor
        ? 'opacity-30 sm:opacity-45 lg:opacity-100 lg:pl-[650px] xl:pl-[740px] lg:pr-[236px] xl:pr-[252px]'
        : isWideDrawer
          ? 'opacity-30 sm:opacity-45 lg:opacity-100 lg:pl-[560px] xl:pl-[640px] lg:pr-[236px] xl:pr-[252px]'
          : 'opacity-30 sm:opacity-45 lg:opacity-100 lg:pl-[410px] xl:pl-[470px] lg:pr-[236px] xl:pr-[252px]';

  const stageVerticalAlignClass = isLedMatrix
    ? isDrawerSection
      ? 'items-center pt-[76px] pb-[138px] lg:pt-[84px] lg:pb-[96px]'
      : 'items-start pt-[78px] pb-[230px] sm:pt-[96px] lg:pt-[92px] lg:pb-[150px]'
    : 'items-end pt-[50px] pb-[104px] sm:pb-[88px] lg:pt-[60px] lg:pb-[88px]';

  const innerVerticalAlignClass = isLedMatrix
    ? isDrawerSection
      ? 'items-center'
      : 'items-start'
    : 'items-end';

  return (
    <div
      aria-label="Personagem Mina"
      className={`pointer-events-none fixed inset-0 z-10 flex ${stageVerticalAlignClass} ${positionClass} transition-all duration-500 ease-out ${drawerPaddingClass}`}
    >
      <div
        key={`${appearance.outfitId}-${appearance.outfitVariationId}-${appearance.framing}`}
        className={`relative flex h-full w-full ${innerVerticalAlignClass} ${positionClass} ${
          !reducedMotion ? 'mina-entrance' : ''
        }`}
      >
        <div
          className={`relative flex h-full w-full ${innerVerticalAlignClass} ${positionClass} ${
            !isLedMatrix ? animationClass : ''
          }`}
        >
          {isLedMatrix ? (
            <div
              data-mina-hit-target="true"
              data-mina-led="true"
              className="pointer-events-auto mt-1 sm:mt-4 w-full max-w-[min(420px,calc((100dvh-300px)*1.33))] sm:max-w-[460px] px-2"
            >
              <MinaLedMatrix
                expression={activeExpression}
                interactionState={interactionState}
                speechAmplitude={speechAmplitude}
                mouthState={mouthState}
                listeningMicroState={listeningMicroPose.state}
                listeningSideBias={listeningMicroPose.sideBias}
                listeningAudioLevel={listeningAudioLevel}
                touchImpulse={touchImpulse}
                ambientMotion={
                  appearance.ambientMotion &&
                  !reducedMotion &&
                  characterQuality !== 'eco'
                }
              />
            </div>
          ) : useSkeletal25DStage ? (
            <div
              className="relative flex h-full w-full items-end justify-center origin-bottom pointer-events-none"
              style={{
                transform: `translate3d(${isDrawerSection ? 0 : roomPanOffsetPx}px, 0, 0) scale(${userScale})`,
                transition: isPanningRoom ? 'none' : 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <div
                className={`relative flex items-end justify-center overflow-hidden h-full w-full ${
                  isPortrait
                    ? 'max-h-[min(680px,100%)] max-w-[min(480px,100%)]'
                    : 'max-h-[min(780px,100%)] max-w-[min(560px,100%)]'
                }`}
              >
                <SkeletalStageCanvas
                  outfitId={appearance.outfitId}
                  activeExpression={activeExpression}
                  activeAnimation={activeAnimation}
                  interactionState={interactionState}
                  speechAmplitude={speechAmplitude}
                  mouthState={mouthState}
                  reducedMotion={reducedMotion}
                  isPausedForStudio={isAnimStudioOpen}
                />
              </div>
            </div>
          ) : (
            <div
              className="relative flex h-full w-full items-end justify-center origin-bottom pointer-events-none"
              style={{
                transform: `translate3d(${(isDrawerSection ? 0 : roomPanOffsetPx) + walkState.walkTranslateX}px, 0, 0)`,
                transition: isPanningRoom ? 'none' : 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
                willChange: 'transform',
              }}
            >
              <div
                className="relative flex h-full w-full items-end justify-center origin-bottom transition-transform duration-300 ease-out"
                style={{
                  transform: `scaleX(${walkState.facing})`,
                }}
              >
                <div
                  className="relative flex h-full w-full items-end justify-center origin-bottom transition-all duration-[1200ms] ease-in-out"
                  style={{
                    transform: `translate3d(${combinedTranslateX}px, ${combinedTranslateY}px, 0) scale(${combinedScale}) rotate(${combinedRotate}deg)`,
                    filter: `brightness(${combinedBrightness})`,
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
                        liveMotion={useLiveMesh}
                        animationState={activeAnimation}
                        interactionState={interactionState}
                        activeExpression={activeExpression}
                        temperament={temperament}
                        idleBodyState={idleBodyPose.state}
                        idleSideBias={idleBodyPose.sideBias}
                        listeningMicroState={listeningMicroPose.state}
                        listeningSideBias={listeningMicroPose.sideBias}
                        listeningAudioLevel={listeningAudioLevel}
                        speechAmplitude={speechAmplitude}
                        animationIntensity={appearance.animationIntensity}
                        touchImpulse={touchImpulse}
                        walkProgress={walkState.walkProgress}
                        walkStridePhase={walkState.walkStridePhase}
                        walkFacing={walkState.facing}
                        className="h-full w-full"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
