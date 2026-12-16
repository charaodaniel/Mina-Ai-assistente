import type { ExpressionId } from '../../types/mina';
import {
  createDefaultHead25DState,
  HairStrandPhysics,
  type Head25DState,
  Rigging,
} from './Rigging';
import { Skeleton, type WorldBoneTransform } from './Skeleton';
import {
  type AnimationClip,
  createDefaultMinaClips,
  removeKeyframeAtTime,
  sampleClipAtTime,
  type SampledPose,
  upsertKeyframe,
} from './Timeline';

export interface AnimatorSnapshot {
  clipId: string;
  time: number;
  duration: number;
  isPlaying: boolean;
  loop: boolean;
  speed: number;
  rootOffsetX: number;
  rootOffsetY: number;
  breathAmount: number;
  headState: Head25DState;
  hairAngles: ReturnType<HairStrandPhysics['getSnapshot']>;
}

const CLIP_NEUTRAL_ANGLES: Record<string, number> = {
  hips: 0,
  spine: 0,
  chest: 0,
  neck: 0,
  head: 0,
  shoulderL: 0.025,
  upperArmL: 0.44,
  forearmL: -0.22,
  handL: 0.07,
  shoulderR: -0.025,
  upperArmR: -0.44,
  forearmR: 0.22,
  handR: -0.07,
  thighL: -0.02,
  shinL: 0.015,
  footL: 0,
  thighR: 0.02,
  shinR: -0.015,
  footR: 0,
};

const LEG_BONE_IDS = new Set([
  'thighL',
  'thighR',
  'shinL',
  'shinR',
  'footL',
  'footR',
]);

const ACTIVE_LEG_CLIP_IDS = new Set(['walk', 'sitting', 'happyJump']);

export class Animator {
  readonly skeleton: Skeleton;
  readonly rigging: Rigging;
  readonly hairPhysics: HairStrandPhysics;

  private clips: Map<string, AnimationClip> = new Map();
  private activeClipId = 'idle';
  private currentTime = 0;
  private isPlaying = true;
  private speed = 1.0;
  private loopOverride: boolean | null = null;

  // Crossfade suave entre animações
  private blendFromPose: SampledPose | null = null;
  private blendElapsed = 0;
  private blendDuration = 0.28;

  // Vida natural contínua (respiração, piscadas, micro olhar)
  private lifeClock = 0;
  private nextBlinkAt = 2.8;
  private blinkTimer = 0;
  private isBlinking = false;
  private naturalLifeEnabled = true;

  // Overrides manuais do editor (para pose/sliders/arraste de articulações)
  private manualBoneOverrides: Record<string, number> = {};
  private manualHeadYaw: number | null = null;
  private manualHeadPitch: number | null = null;
  private manualMouthOpen = 0;

  private headState: Head25DState = createDefaultHead25DState();
  private rootOffsetX = 0;
  private rootOffsetY = 0;
  private breathAmount = 0;

  constructor(
    skeleton?: Skeleton,
    rigging?: Rigging,
    initialClips?: Record<string, AnimationClip>
  ) {
    this.skeleton = skeleton ?? new Skeleton();
    this.rigging = rigging ?? new Rigging();
    this.hairPhysics = new HairStrandPhysics();

    const clipMap = initialClips ?? createDefaultMinaClips();
    for (const clip of Object.values(clipMap)) {
      this.clips.set(clip.id, {
        ...clip,
        keyframes: clip.keyframes.map((kf) => ({
          ...kf,
          boneAngles: { ...kf.boneAngles },
        })),
      });
    }

    this.applyPoseAtCurrentTime(0.016);
  }

  getClips(): AnimationClip[] {
    return Array.from(this.clips.values());
  }

  getClip(id: string): AnimationClip | undefined {
    return this.clips.get(id);
  }

  getActiveClip(): AnimationClip {
    return this.clips.get(this.activeClipId) ?? Array.from(this.clips.values())[0];
  }

  setClips(clips: AnimationClip[]): void {
    this.clips.clear();
    for (const c of clips) {
      this.clips.set(c.id, {
        ...c,
        keyframes: c.keyframes.map((kf) => ({
          ...kf,
          boneAngles: { ...kf.boneAngles },
        })),
      });
    }
    if (!this.clips.has(this.activeClipId)) {
      const first = clips[0];
      if (first) this.activeClipId = first.id;
    }
    this.currentTime = 0;
    this.clearManualOverrides();
  }

  play(clipId: string, fadeDuration = 0.28): void {
    const nextClip = this.clips.get(clipId);
    if (!nextClip) return;

    if (this.activeClipId !== clipId) {
      this.blendFromPose = this.captureCurrentPose();
      this.blendElapsed = 0;
      this.blendDuration = Math.max(0.05, fadeDuration);
    }

    this.activeClipId = clipId;
    this.currentTime = 0;
    this.isPlaying = true;
    this.clearManualOverrides();
  }

  pause(): void {
    this.isPlaying = false;
  }

  resume(): void {
    this.isPlaying = true;
    this.clearManualOverrides();
  }

  seek(time: number): void {
    const clip = this.getActiveClip();
    const duration = Math.max(0.05, clip.duration);
    this.currentTime = Math.max(0, Math.min(duration, time));
    this.clearManualOverrides();
    this.applyPoseAtCurrentTime(0.016);
  }

  setSpeed(speed: number): void {
    this.speed = Math.max(0.1, Math.min(3.0, speed));
  }

  setLoop(loop: boolean | null): void {
    this.loopOverride = loop;
  }

  setNaturalLifeEnabled(enabled: boolean): void {
    this.naturalLifeEnabled = enabled;
  }

  setExpression(expression: ExpressionId): void {
    this.headState.expression = expression;
  }

  setMouthOpen(amount: number): void {
    this.manualMouthOpen = Math.max(0, Math.min(1, amount));
    this.headState.mouthOpen = this.manualMouthOpen;
  }

  setManualHeadLook(yaw: number | null, pitch: number | null): void {
    this.manualHeadYaw = yaw === null ? null : Math.max(-0.85, Math.min(0.85, yaw));
    this.manualHeadPitch = pitch === null ? null : Math.max(-0.55, Math.min(0.55, pitch));
  }

  setBoneAngleManual(boneId: string, angle: number): void {
    this.skeleton.setBoneAngle(boneId, angle, true);
    const updated = this.skeleton.getBone(boneId)?.angle ?? angle;
    this.manualBoneOverrides[boneId] = updated;
  }

  clearManualOverrides(): void {
    this.manualBoneOverrides = {};
  }

  captureKeyframeAtCurrentTime(): AnimationClip {
    const clip = this.getActiveClip();
    const boneAngles: Record<string, number> = {};
    for (const bone of this.skeleton.getAllBones()) {
      const neutral = CLIP_NEUTRAL_ANGLES[bone.id] ?? 0;
      const scale = this.getBoneClipDeltaScale(bone.id, clip.id);
      const encoded = neutral + (bone.angle - bone.restAngle) / scale;
      boneAngles[bone.id] = Number(encoded.toFixed(4));
    }
    const updated = upsertKeyframe(clip, {
      time: Number(this.currentTime.toFixed(2)),
      boneAngles,
      headYaw: Number(this.headState.yaw.toFixed(3)),
      headPitch: Number(this.headState.pitch.toFixed(3)),
      rootOffsetX: Number(this.rootOffsetX.toFixed(2)),
      rootOffsetY: Number(this.rootOffsetY.toFixed(2)),
    });
    this.clips.set(updated.id, updated);
    this.clearManualOverrides();
    return updated;
  }

  deleteKeyframeAtCurrentTime(): AnimationClip {
    const clip = this.getActiveClip();
    const updated = removeKeyframeAtTime(clip, this.currentTime);
    this.clips.set(updated.id, updated);
    return updated;
  }

  update(dt: number, worldHeadTransform?: WorldBoneTransform): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.lifeClock += safeDt;

    const clip = this.getActiveClip();
    const shouldLoop = this.loopOverride ?? clip.loop;

    if (this.isPlaying) {
      this.currentTime += safeDt * this.speed;
      if (shouldLoop) {
        if (clip.duration > 0) {
          this.currentTime = this.currentTime % clip.duration;
        }
      } else if (this.currentTime >= clip.duration) {
        this.currentTime = clip.duration;
        this.isPlaying = false;
      }
    }

    if (this.blendFromPose) {
      this.blendElapsed += safeDt;
      if (this.blendElapsed >= this.blendDuration) {
        this.blendFromPose = null;
      }
    }

    this.applyPoseAtCurrentTime(safeDt, worldHeadTransform);
  }

  private captureCurrentPose(): SampledPose {
    const boneAngles: Record<string, number> = {};
    for (const bone of this.skeleton.getAllBones()) {
      boneAngles[bone.id] = bone.angle;
    }
    return {
      boneAngles,
      headYaw: this.headState.yaw,
      headPitch: this.headState.pitch,
      rootOffsetX: this.rootOffsetX,
      rootOffsetY: this.rootOffsetY,
    };
  }

  private getBoneClipDeltaScale(boneId: string, clipId: string): number {
    if (LEG_BONE_IDS.has(boneId)) {
      return ACTIVE_LEG_CLIP_IDS.has(clipId) ? 0.85 : 0.35;
    }
    if (boneId === 'hips' && !ACTIVE_LEG_CLIP_IDS.has(clipId)) {
      return 0.65;
    }
    return 1;
  }

  private resolveTargetBoneAngle(
    boneId: string,
    restAngle: number,
    sampledAngle: number | undefined,
    clipId: string
  ): number {
    if (sampledAngle === undefined) return restAngle;
    const neutral = CLIP_NEUTRAL_ANGLES[boneId] ?? 0;
    const scale = this.getBoneClipDeltaScale(boneId, clipId);
    return restAngle + (sampledAngle - neutral) * scale;
  }

  private applyPoseAtCurrentTime(dt: number, worldHeadTransform?: WorldBoneTransform): void {
    const clip = this.getActiveClip();
    const sampled = sampleClipAtTime(clip, this.currentTime);

    // Converte o pose do clipe para o espaço calibrado do figurino atual
    const resolvedAngles: Record<string, number> = {};
    for (const bone of this.skeleton.getAllBones()) {
      resolvedAngles[bone.id] = this.resolveTargetBoneAngle(
        bone.id,
        bone.restAngle,
        sampled.boneAngles[bone.id],
        clip.id
      );
    }

    let targetPose: SampledPose = {
      ...sampled,
      boneAngles: resolvedAngles,
    };

    if (this.blendFromPose) {
      const t = Math.min(1, this.blendElapsed / this.blendDuration);
      const smooth = t * t * (3 - 2 * t);
      const blendedAngles: Record<string, number> = {};
      for (const bone of this.skeleton.getAllBones()) {
        const rest = bone.restAngle;
        const a = this.blendFromPose.boneAngles[bone.id] ?? rest;
        const b = resolvedAngles[bone.id] ?? rest;
        blendedAngles[bone.id] = a + (b - a) * smooth;
      }
      targetPose = {
        boneAngles: blendedAngles,
        headYaw: this.blendFromPose.headYaw + (sampled.headYaw - this.blendFromPose.headYaw) * smooth,
        headPitch: this.blendFromPose.headPitch + (sampled.headPitch - this.blendFromPose.headPitch) * smooth,
        rootOffsetX: this.blendFromPose.rootOffsetX + (sampled.rootOffsetX - this.blendFromPose.rootOffsetX) * smooth,
        rootOffsetY: this.blendFromPose.rootOffsetY + (sampled.rootOffsetY - this.blendFromPose.rootOffsetY) * smooth,
      };
    }

    // Camada orgânica de respiração e vida contínua que acompanha o corpo todo (espera viva e natural)
    const breathPhase = this.lifeClock * 1.85;
    const breathCurve = (Math.sin(breathPhase - Math.PI / 2) + 1) * 0.5;
    const isIdle = clip.id === 'idle';
    const idleBoost = isIdle ? 1.28 : 0.88;
    const bodyWaveScale = isIdle ? 1.35 : 0.9;
    this.breathAmount = this.naturalLifeEnabled ? breathCurve * idleBoost : 0;

    const swayHips = this.naturalLifeEnabled ? Math.sin(breathPhase * 0.5) * 0.018 * bodyWaveScale : 0;
    const swaySpine = this.naturalLifeEnabled ? Math.sin(breathPhase * 0.5 - 0.35) * 0.02 * bodyWaveScale : 0;
    const breathChest = this.naturalLifeEnabled ? Math.sin(breathPhase) * 0.018 : 0;
    const followNeck = this.naturalLifeEnabled ? Math.sin(breathPhase - 0.6) * 0.015 * bodyWaveScale : 0;
    const followHead = this.naturalLifeEnabled ? Math.sin(breathPhase - 1.15) * 0.022 * bodyWaveScale : 0;
    const breathShoulder = this.naturalLifeEnabled ? (breathCurve - 0.5) * 0.034 : 0;
    const lagUpperArm = this.naturalLifeEnabled ? Math.sin(breathPhase - 0.35) * 0.024 * bodyWaveScale : 0;
    const lagForearm = this.naturalLifeEnabled ? Math.sin(breathPhase - 0.95) * 0.036 * bodyWaveScale : 0;
    const lagHand = this.naturalLifeEnabled ? Math.sin(breathPhase - 1.45) * 0.048 * bodyWaveScale : 0;

    for (const bone of this.skeleton.getAllBones()) {
      if (bone.id in this.manualBoneOverrides) {
        this.skeleton.setBoneAngle(bone.id, this.manualBoneOverrides[bone.id], true);
        continue;
      }

      let angle = targetPose.boneAngles[bone.id] ?? bone.restAngle;
      if (bone.id === 'hips') angle += swayHips;
      if (bone.id === 'spine') angle += swaySpine;
      if (bone.id === 'chest') angle += breathChest;
      if (bone.id === 'neck') angle += followNeck;
      if (bone.id === 'head') angle += followHead;
      if (bone.id === 'shoulderL') angle += breathShoulder;
      if (bone.id === 'shoulderR') angle -= breathShoulder;
      if (bone.id === 'upperArmL') angle += lagUpperArm;
      if (bone.id === 'upperArmR') angle -= lagUpperArm;
      if (bone.id === 'forearmL') angle -= lagForearm;
      if (bone.id === 'forearmR') angle += lagForearm;
      if (bone.id === 'handL') angle += lagHand;
      if (bone.id === 'handR') angle -= lagHand;

      this.skeleton.setBoneAngle(bone.id, angle, true);
    }

    this.rootOffsetX =
      targetPose.rootOffsetX +
      (this.naturalLifeEnabled ? Math.sin(breathPhase * 0.5) * 1.4 * bodyWaveScale : 0);
    this.rootOffsetY = targetPose.rootOffsetY;

    // Piscadas naturais orgânicas
    if (this.naturalLifeEnabled) {
      if (!this.isBlinking && this.lifeClock >= this.nextBlinkAt) {
        this.isBlinking = true;
        this.blinkTimer = 0;
      }
      if (this.isBlinking) {
        this.blinkTimer += dt;
        const blinkDuration = 0.19;
        if (this.blinkTimer >= blinkDuration) {
          this.isBlinking = false;
          this.headState.blink = 0;
          this.nextBlinkAt = this.lifeClock + 2.7 + ((Math.sin(this.lifeClock * 13.7) + 1) * 1.1);
        } else {
          const p = this.blinkTimer / blinkDuration;
          this.headState.blink = Math.sin(p * Math.PI);
        }
      } else {
        this.headState.blink = 0;
      }

      // Micro movimento ocular curioso enquanto espera
      this.headState.eyeLookX =
        Math.sin(this.lifeClock * 0.65) * 0.24 + Math.sin(this.lifeClock * 1.45) * 0.08;
      this.headState.eyeLookY =
        Math.cos(this.lifeClock * 0.45) * 0.12 + Math.sin(this.lifeClock * 0.9) * 0.05;
    } else {
      this.headState.blink = 0;
      this.headState.eyeLookX = 0;
      this.headState.eyeLookY = 0;
    }

    // Cadência labial suave e delicada durante demonstração de fala quando não controlada pelo áudio
    if (this.manualMouthOpen > 0.03) {
      this.headState.mouthOpen = Math.min(0.68, this.manualMouthOpen * 0.85);
    } else if (clip.id === 'talking' && this.isPlaying) {
      const wave =
        Math.sin(this.lifeClock * 9.2) * 0.16 +
        Math.sin(this.lifeClock * 15.6) * 0.12 +
        0.24;
      this.headState.mouthOpen = Math.max(0, Math.min(0.56, wave));
    } else {
      this.headState.mouthOpen = 0;
    }

    const microYaw = this.naturalLifeEnabled ? Math.sin(this.lifeClock * 0.58) * 0.065 : 0;
    const microPitch = this.naturalLifeEnabled ? Math.cos(this.lifeClock * 0.44) * 0.035 : 0;

    this.headState.yaw =
      this.manualHeadYaw !== null ? this.manualHeadYaw : targetPose.headYaw + microYaw;
    this.headState.pitch =
      this.manualHeadPitch !== null ? this.manualHeadPitch : targetPose.headPitch + microPitch;

    // Simulação física de cabelo e mechas acompanhando todo movimento do corpo + brisa suave
    const headX = worldHeadTransform?.startX ?? 0;
    const headY = worldHeadTransform?.startY ?? 0;
    const headRot = worldHeadTransform?.accumulatedRotation ?? 0;
    const breeze = this.naturalLifeEnabled
      ? Math.sin(this.lifeClock * 1.35) * 0.048 + Math.sin(this.lifeClock * 2.15) * 0.022
      : 0;

    this.hairPhysics.step(dt, headX, headY, headRot, breeze);
  }

  getSnapshot(): AnimatorSnapshot {
    const clip = this.getActiveClip();
    return {
      clipId: clip.id,
      time: this.currentTime,
      duration: clip.duration,
      isPlaying: this.isPlaying,
      loop: this.loopOverride ?? clip.loop,
      speed: this.speed,
      rootOffsetX: this.rootOffsetX,
      rootOffsetY: this.rootOffsetY,
      breathAmount: this.breathAmount,
      headState: { ...this.headState },
      hairAngles: this.hairPhysics.getSnapshot(),
    };
  }
}
