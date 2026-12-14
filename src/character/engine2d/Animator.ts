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
      boneAngles[bone.id] = Number(bone.angle.toFixed(4));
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

  private applyPoseAtCurrentTime(dt: number, worldHeadTransform?: WorldBoneTransform): void {
    const clip = this.getActiveClip();
    const sampled = sampleClipAtTime(clip, this.currentTime);

    let targetPose = sampled;
    if (this.blendFromPose) {
      const t = Math.min(1, this.blendElapsed / this.blendDuration);
      const smooth = t * t * (3 - 2 * t);
      const blendedAngles: Record<string, number> = {};
      const ids = new Set([
        ...Object.keys(this.blendFromPose.boneAngles),
        ...Object.keys(sampled.boneAngles),
      ]);
      for (const id of ids) {
        const a = this.blendFromPose.boneAngles[id] ?? 0;
        const b = sampled.boneAngles[id] ?? 0;
        blendedAngles[id] = a + (b - a) * smooth;
      }
      targetPose = {
        boneAngles: blendedAngles,
        headYaw: this.blendFromPose.headYaw + (sampled.headYaw - this.blendFromPose.headYaw) * smooth,
        headPitch: this.blendFromPose.headPitch + (sampled.headPitch - this.blendFromPose.headPitch) * smooth,
        rootOffsetX: this.blendFromPose.rootOffsetX + (sampled.rootOffsetX - this.blendFromPose.rootOffsetX) * smooth,
        rootOffsetY: this.blendFromPose.rootOffsetY + (sampled.rootOffsetY - this.blendFromPose.rootOffsetY) * smooth,
      };
    }

    // Camada sutil de respiração e vida contínua (tórax/peito sobe e desce naturalmente sem distorcer o corpo)
    const breathPhase = this.lifeClock * 2.05;
    const breathCurve = (Math.sin(breathPhase - Math.PI / 2) + 1) * 0.5;
    const idleBoost = clip.id === 'idle' ? 1.15 : 0.85;
    this.breathAmount = this.naturalLifeEnabled ? breathCurve * idleBoost : 0;

    const breathChest = this.naturalLifeEnabled ? Math.sin(breathPhase) * 0.014 : 0;
    const breathShoulder = this.naturalLifeEnabled ? (breathCurve - 0.5) * 0.028 : 0;

    for (const bone of this.skeleton.getAllBones()) {
      if (bone.id in this.manualBoneOverrides) {
        this.skeleton.setBoneAngle(bone.id, this.manualBoneOverrides[bone.id], true);
        continue;
      }

      let angle = targetPose.boneAngles[bone.id] ?? bone.restAngle;
      if (bone.id === 'chest') angle += breathChest;
      if (bone.id === 'shoulderL') angle += breathShoulder;
      if (bone.id === 'shoulderR') angle -= breathShoulder;

      this.skeleton.setBoneAngle(bone.id, angle, true);
    }

    this.rootOffsetX = targetPose.rootOffsetX;
    this.rootOffsetY = targetPose.rootOffsetY + (this.naturalLifeEnabled ? Math.sin(breathPhase) * 0.9 : 0);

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

      // Micro movimento ocular suave
      this.headState.eyeLookX = Math.sin(this.lifeClock * 0.65) * 0.16;
      this.headState.eyeLookY = Math.cos(this.lifeClock * 0.45) * 0.08;
    } else {
      this.headState.blink = 0;
      this.headState.eyeLookX = 0;
      this.headState.eyeLookY = 0;
    }

    // Cadência labial automática durante demonstração de fala quando não controlada pelo áudio
    if (this.manualMouthOpen > 0.03) {
      this.headState.mouthOpen = this.manualMouthOpen;
    } else if (clip.id === 'talking' && this.isPlaying) {
      const wave =
        Math.sin(this.lifeClock * 10.5) * 0.32 +
        Math.sin(this.lifeClock * 17.2) * 0.22 +
        0.26;
      this.headState.mouthOpen = Math.max(0, Math.min(1, wave));
    } else {
      this.headState.mouthOpen = 0;
    }

    const microYaw = this.naturalLifeEnabled ? Math.sin(this.lifeClock * 0.72) * 0.045 : 0;
    const microPitch = this.naturalLifeEnabled ? Math.cos(this.lifeClock * 0.55) * 0.025 : 0;

    this.headState.yaw =
      this.manualHeadYaw !== null ? this.manualHeadYaw : targetPose.headYaw + microYaw;
    this.headState.pitch =
      this.manualHeadPitch !== null ? this.manualHeadPitch : targetPose.headPitch + microPitch;

    // Simulação física de cabelo e mechas (sem esticar, só rotação angular com atraso e gravidade)
    const headX = worldHeadTransform?.startX ?? 0;
    const headY = worldHeadTransform?.startY ?? 0;
    const headRot = worldHeadTransform?.accumulatedRotation ?? 0;
    const breeze = this.naturalLifeEnabled ? Math.sin(this.lifeClock * 1.45) * 0.028 : 0;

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
