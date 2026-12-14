export interface Keyframe {
  /** Tempo em segundos dentro do clipe */
  time: number;
  /** Ângulos dos ossos em radianos */
  boneAngles: Record<string, number>;
  /** Parâmetros opcionais de profundidade 2.5D da cabeça e deslocamento raiz */
  headYaw?: number;
  headPitch?: number;
  rootOffsetX?: number;
  rootOffsetY?: number;
}

export interface AnimationClip {
  id: string;
  name: string;
  duration: number;
  loop: boolean;
  keyframes: Keyframe[];
}

export interface SampledPose {
  boneAngles: Record<string, number>;
  headYaw: number;
  headPitch: number;
  rootOffsetX: number;
  rootOffsetY: number;
}

function easeInOutSine(t: number): number {
  return (1 - Math.cos(Math.PI * t)) * 0.5;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function sortKeyframes(keyframes: Keyframe[]): Keyframe[] {
  return [...keyframes].sort((a, b) => a.time - b.time);
}

export function upsertKeyframe(clip: AnimationClip, keyframe: Keyframe): AnimationClip {
  const epsilon = 0.04;
  const remaining = clip.keyframes.filter(
    (kf) => Math.abs(kf.time - keyframe.time) > epsilon
  );
  const next = sortKeyframes([...remaining, { ...keyframe, boneAngles: { ...keyframe.boneAngles } }]);
  return { ...clip, keyframes: next };
}

export function removeKeyframeAtTime(clip: AnimationClip, time: number): AnimationClip {
  if (clip.keyframes.length <= 1) return clip;
  const epsilon = 0.04;
  const next = clip.keyframes.filter((kf) => Math.abs(kf.time - time) > epsilon);
  return next.length > 0 ? { ...clip, keyframes: next } : clip;
}

export function sampleClipAtTime(clip: AnimationClip, rawTime: number): SampledPose {
  const kfs = sortKeyframes(clip.keyframes);
  if (kfs.length === 0) {
    return {
      boneAngles: {},
      headYaw: 0,
      headPitch: 0,
      rootOffsetX: 0,
      rootOffsetY: 0,
    };
  }

  const duration = Math.max(0.05, clip.duration);
  let t = rawTime;
  if (clip.loop) {
    t = ((rawTime % duration) + duration) % duration;
  } else {
    t = Math.max(0, Math.min(duration, rawTime));
  }

  let prev = kfs[0];
  let next = kfs[kfs.length - 1];

  if (t <= kfs[0].time) {
    prev = clip.loop ? kfs[kfs.length - 1] : kfs[0];
    next = kfs[0];
  } else if (t >= kfs[kfs.length - 1].time) {
    prev = kfs[kfs.length - 1];
    next = clip.loop ? kfs[0] : kfs[kfs.length - 1];
  } else {
    for (let i = 0; i < kfs.length - 1; i++) {
      if (t >= kfs[i].time && t <= kfs[i + 1].time) {
        prev = kfs[i];
        next = kfs[i + 1];
        break;
      }
    }
  }

  let span = next.time - prev.time;
  let localT = 0;

  if (span <= 0 && clip.loop && prev !== next) {
    // Wrap-around entre último keyframe e primeiro
    span = duration - prev.time + next.time;
    const elapsed = t >= prev.time ? t - prev.time : duration - prev.time + t;
    localT = span > 0 ? Math.max(0, Math.min(1, elapsed / span)) : 0;
  } else if (span > 0) {
    localT = Math.max(0, Math.min(1, (t - prev.time) / span));
  }

  const eased = easeInOutSine(localT);
  const allBoneIds = new Set([
    ...Object.keys(prev.boneAngles),
    ...Object.keys(next.boneAngles),
  ]);

  const boneAngles: Record<string, number> = {};
  for (const id of allBoneIds) {
    const a = prev.boneAngles[id] ?? 0;
    const b = next.boneAngles[id] ?? 0;
    boneAngles[id] = lerp(a, b, eased);
  }

  return {
    boneAngles,
    headYaw: lerp(prev.headYaw ?? 0, next.headYaw ?? 0, eased),
    headPitch: lerp(prev.headPitch ?? 0, next.headPitch ?? 0, eased),
    rootOffsetX: lerp(prev.rootOffsetX ?? 0, next.rootOffsetX ?? 0, eased),
    rootOffsetY: lerp(prev.rootOffsetY ?? 0, next.rootOffsetY ?? 0, eased),
  };
}

export function createDefaultMinaClips(): Record<string, AnimationClip> {
  return {
    idle: {
      id: 'idle',
      name: 'Esperando / Respiração Viva (Idle)',
      duration: 6.4,
      loop: true,
      keyframes: [
        {
          time: 0,
          headYaw: -0.09,
          headPitch: 0.02,
          rootOffsetX: -3.2,
          rootOffsetY: 0,
          boneAngles: {
            hips: 0.052,
            spine: -0.045,
            chest: -0.025,
            neck: 0.018,
            head: 0.052,
            shoulderL: 0.025,
            upperArmL: 0.365,
            forearmL: -0.28,
            handL: 0.06,
            shoulderR: -0.02,
            upperArmR: -0.275,
            forearmR: 0.24,
            handR: -0.05,
            thighL: 0.015,
            shinL: 0.015,
            footL: -0.03,
            thighR: 0.068,
            shinR: -0.035,
            footR: -0.033,
          },
        },
        {
          time: 1.6,
          headYaw: 0.09,
          headPitch: -0.045,
          rootOffsetX: 1.4,
          rootOffsetY: 0,
          boneAngles: {
            hips: -0.015,
            spine: 0.025,
            chest: 0.035,
            neck: -0.012,
            head: -0.038,
            shoulderL: 0.042,
            upperArmL: 0.33,
            forearmL: -0.35,
            handL: 0.12,
            shoulderR: -0.042,
            upperArmR: -0.335,
            forearmR: 0.35,
            handR: -0.12,
            thighL: -0.038,
            shinL: 0.02,
            footL: 0.018,
            thighR: 0.022,
            shinR: -0.01,
            footR: -0.012,
          },
        },
        {
          time: 3.2,
          headYaw: 0.13,
          headPitch: 0.01,
          rootOffsetX: 3.6,
          rootOffsetY: 0,
          boneAngles: {
            hips: -0.055,
            spine: 0.048,
            chest: 0.025,
            neck: -0.02,
            head: -0.058,
            shoulderL: 0.02,
            upperArmL: 0.275,
            forearmL: -0.23,
            handL: 0.04,
            shoulderR: -0.025,
            upperArmR: -0.37,
            forearmR: 0.3,
            handR: -0.08,
            thighL: -0.068,
            shinL: 0.035,
            footL: 0.033,
            thighR: -0.015,
            shinR: -0.015,
            footR: 0.03,
          },
        },
        {
          time: 4.8,
          headYaw: -0.04,
          headPitch: 0.03,
          rootOffsetX: -1.0,
          rootOffsetY: 0,
          boneAngles: {
            hips: 0.02,
            spine: -0.018,
            chest: -0.022,
            neck: 0.016,
            head: 0.042,
            shoulderL: 0.035,
            upperArmL: 0.34,
            forearmL: -0.4,
            handL: 0.14,
            shoulderR: -0.035,
            upperArmR: -0.32,
            forearmR: 0.38,
            handR: -0.14,
            thighL: -0.015,
            shinL: 0.01,
            footL: 0.005,
            thighR: 0.045,
            shinR: -0.022,
            footR: -0.023,
          },
        },
      ],
    },

    wave: {
      id: 'wave',
      name: 'Saudação / Oi (Fofa e Suave)',
      duration: 2.8,
      loop: true,
      keyframes: [
        {
          time: 0,
          headYaw: 0.08,
          headPitch: -0.03,
          rootOffsetY: 0,
          boneAngles: {
            hips: -0.03,
            spine: 0.035,
            chest: 0.025,
            neck: 0.02,
            head: 0.06,
            shoulderL: 0.02,
            upperArmL: 0.34,
            forearmL: -0.36,
            handL: 0.08,
            shoulderR: -0.18,
            upperArmR: -1.52,
            forearmR: -1.16,
            handR: -0.14,
            thighL: -0.01,
            shinL: 0.01,
            footL: 0,
            thighR: 0.05,
            shinR: -0.03,
            footR: -0.02,
          },
        },
        {
          time: 0.7,
          headYaw: 0.14,
          headPitch: -0.05,
          rootOffsetY: -2.2,
          boneAngles: {
            hips: -0.045,
            spine: 0.05,
            chest: 0.035,
            neck: 0.03,
            head: 0.095,
            shoulderL: 0.03,
            upperArmL: 0.37,
            forearmL: -0.42,
            handL: 0.12,
            shoulderR: -0.22,
            upperArmR: -1.62,
            forearmR: -0.82,
            handR: 0.18,
            thighL: -0.005,
            shinL: 0.005,
            footL: 0,
            thighR: 0.055,
            shinR: -0.035,
            footR: -0.02,
          },
        },
        {
          time: 1.4,
          headYaw: 0.1,
          headPitch: -0.035,
          rootOffsetY: -0.8,
          boneAngles: {
            hips: -0.025,
            spine: 0.03,
            chest: 0.02,
            neck: 0.02,
            head: 0.055,
            shoulderL: 0.02,
            upperArmL: 0.34,
            forearmL: -0.35,
            handL: 0.08,
            shoulderR: -0.19,
            upperArmR: -1.54,
            forearmR: -1.32,
            handR: -0.22,
            thighL: -0.01,
            shinL: 0.01,
            footL: 0,
            thighR: 0.045,
            shinR: -0.025,
            footR: -0.02,
          },
        },
        {
          time: 2.1,
          headYaw: 0.15,
          headPitch: -0.05,
          rootOffsetY: -2.0,
          boneAngles: {
            hips: -0.04,
            spine: 0.045,
            chest: 0.032,
            neck: 0.028,
            head: 0.088,
            shoulderL: 0.03,
            upperArmL: 0.365,
            forearmL: -0.4,
            handL: 0.11,
            shoulderR: -0.21,
            upperArmR: -1.6,
            forearmR: -0.88,
            handR: 0.16,
            thighL: -0.005,
            shinL: 0.005,
            footL: 0,
            thighR: 0.052,
            shinR: -0.032,
            footR: -0.02,
          },
        },
      ],
    },

    walk: {
      id: 'walk',
      name: 'Caminhada Articulada',
      duration: 1.3,
      loop: true,
      keyframes: [
        {
          time: 0,
          headYaw: 0.06,
          headPitch: 0.015,
          rootOffsetY: 2.0,
          boneAngles: {
            hips: 0.025,
            spine: -0.02,
            chest: 0.015,
            neck: 0,
            head: -0.015,
            shoulderL: 0.02,
            upperArmL: 0.44,
            forearmL: -0.34,
            handL: 0.04,
            shoulderR: -0.02,
            upperArmR: -0.22,
            forearmR: 0.24,
            handR: -0.04,
            thighL: -0.18,
            shinL: 0.2,
            footL: 0.04,
            thighR: 0.18,
            shinR: 0.06,
            footR: -0.08,
          },
        },
        {
          time: 0.325,
          headYaw: 0.02,
          headPitch: -0.015,
          rootOffsetY: -2.5,
          boneAngles: {
            hips: 0.005,
            spine: 0,
            chest: 0,
            neck: 0,
            head: 0.015,
            shoulderL: 0.01,
            upperArmL: 0.32,
            forearmL: -0.22,
            handL: -0.02,
            shoulderR: -0.01,
            upperArmR: -0.32,
            forearmR: 0.22,
            handR: 0.02,
            thighL: -0.04,
            shinL: 0.05,
            footL: -0.01,
            thighR: 0.06,
            shinR: 0.28,
            footR: -0.12,
          },
        },
        {
          time: 0.65,
          headYaw: -0.06,
          headPitch: 0.015,
          rootOffsetY: 2.0,
          boneAngles: {
            hips: -0.025,
            spine: 0.02,
            chest: -0.015,
            neck: 0,
            head: 0.015,
            shoulderL: 0.02,
            upperArmL: 0.22,
            forearmL: -0.24,
            handL: -0.04,
            shoulderR: -0.02,
            upperArmR: -0.44,
            forearmR: 0.34,
            handR: 0.04,
            thighL: 0.18,
            shinL: 0.06,
            footL: -0.08,
            thighR: -0.18,
            shinR: 0.2,
            footR: 0.04,
          },
        },
        {
          time: 0.975,
          headYaw: -0.02,
          headPitch: -0.015,
          rootOffsetY: -2.5,
          boneAngles: {
            hips: -0.005,
            spine: 0,
            chest: 0,
            neck: 0,
            head: -0.015,
            shoulderL: 0.01,
            upperArmL: 0.32,
            forearmL: -0.22,
            handL: 0.02,
            shoulderR: -0.01,
            upperArmR: -0.32,
            forearmR: 0.22,
            handR: -0.02,
            thighL: 0.06,
            shinL: 0.28,
            footL: -0.12,
            thighR: -0.04,
            shinR: 0.05,
            footR: -0.01,
          },
        },
      ],
    },

    sitting: {
      id: 'sitting',
      name: 'Postura Sentada',
      duration: 3.8,
      loop: true,
      keyframes: [
        {
          time: 0,
          headYaw: 0.09,
          headPitch: 0.03,
          rootOffsetY: 36,
          boneAngles: {
            hips: -0.03,
            spine: 0.025,
            chest: 0.02,
            neck: -0.01,
            head: 0.04,
            shoulderL: 0.02,
            upperArmL: 0.36,
            forearmL: -0.78,
            handL: 0.16,
            shoulderR: -0.02,
            upperArmR: -0.36,
            forearmR: 0.78,
            handR: -0.16,
            thighL: 0.24,
            shinL: -0.22,
            footL: -0.02,
            thighR: -0.24,
            shinR: 0.22,
            footR: 0.02,
          },
        },
        {
          time: 1.9,
          headYaw: -0.07,
          headPitch: -0.02,
          rootOffsetY: 34,
          boneAngles: {
            hips: -0.015,
            spine: 0.015,
            chest: 0.032,
            neck: -0.015,
            head: -0.035,
            shoulderL: 0.03,
            upperArmL: 0.38,
            forearmL: -0.72,
            handL: 0.2,
            shoulderR: -0.03,
            upperArmR: -0.38,
            forearmR: 0.72,
            handR: -0.2,
            thighL: 0.27,
            shinL: -0.25,
            footL: -0.02,
            thighR: -0.27,
            shinR: 0.25,
            footR: 0.02,
          },
        },
      ],
    },

    talking: {
      id: 'talking',
      name: 'Conversando (Gestos Naturais)',
      duration: 3.2,
      loop: true,
      keyframes: [
        {
          time: 0,
          headYaw: -0.08,
          headPitch: -0.025,
          rootOffsetY: 0,
          boneAngles: {
            hips: 0.015,
            spine: 0.015,
            chest: -0.015,
            neck: 0.01,
            head: -0.04,
            shoulderL: 0.03,
            upperArmL: 0.42,
            forearmL: -0.82,
            handL: 0.18,
            shoulderR: -0.02,
            upperArmR: -0.36,
            forearmR: 0.64,
            handR: -0.12,
            thighL: -0.02,
            shinL: 0.01,
            footL: 0.01,
            thighR: 0.025,
            shinR: -0.01,
            footR: -0.015,
          },
        },
        {
          time: 0.85,
          headYaw: 0.09,
          headPitch: 0.03,
          rootOffsetY: -1.4,
          boneAngles: {
            hips: -0.015,
            spine: -0.01,
            chest: 0.022,
            neck: -0.015,
            head: 0.045,
            shoulderL: 0.02,
            upperArmL: 0.36,
            forearmL: -0.62,
            handL: 0.1,
            shoulderR: -0.04,
            upperArmR: -0.46,
            forearmR: 0.96,
            handR: -0.24,
            thighL: -0.015,
            shinL: 0.005,
            footL: 0.01,
            thighR: 0.03,
            shinR: -0.015,
            footR: -0.015,
          },
        },
        {
          time: 1.75,
          headYaw: 0.03,
          headPitch: -0.045,
          rootOffsetY: -0.8,
          boneAngles: {
            hips: 0.01,
            spine: 0.018,
            chest: 0.01,
            neck: 0,
            head: -0.015,
            shoulderL: 0.04,
            upperArmL: 0.48,
            forearmL: -0.94,
            handL: 0.22,
            shoulderR: -0.035,
            upperArmR: -0.42,
            forearmR: 0.88,
            handR: -0.18,
            thighL: -0.022,
            shinL: 0.01,
            footL: 0.012,
            thighR: 0.025,
            shinR: -0.01,
            footR: -0.015,
          },
        },
        {
          time: 2.55,
          headYaw: -0.05,
          headPitch: 0.01,
          rootOffsetY: -0.3,
          boneAngles: {
            hips: 0.008,
            spine: 0.01,
            chest: -0.008,
            neck: 0.008,
            head: -0.03,
            shoulderL: 0.025,
            upperArmL: 0.39,
            forearmL: -0.74,
            handL: 0.14,
            shoulderR: -0.025,
            upperArmR: -0.38,
            forearmR: 0.72,
            handR: -0.14,
            thighL: -0.02,
            shinL: 0.01,
            footL: 0.01,
            thighR: 0.025,
            shinR: -0.01,
            footR: -0.015,
          },
        },
      ],
    },

    thinking: {
      id: 'thinking',
      name: 'Pensativa (Olhar Lateral)',
      duration: 3.6,
      loop: true,
      keyframes: [
        {
          time: 0,
          headYaw: -0.24,
          headPitch: -0.06,
          rootOffsetY: 0,
          boneAngles: {
            hips: 0.025,
            spine: 0.025,
            chest: 0.018,
            neck: -0.03,
            head: -0.1,
            shoulderL: 0.015,
            upperArmL: 0.33,
            forearmL: -0.32,
            handL: 0.08,
            shoulderR: -0.12,
            upperArmR: -0.66,
            forearmR: -2.38,
            handR: -0.16,
            thighL: -0.015,
            shinL: 0.005,
            footL: 0.01,
            thighR: 0.04,
            shinR: -0.02,
            footR: -0.02,
          },
        },
        {
          time: 1.8,
          headYaw: -0.18,
          headPitch: -0.09,
          rootOffsetY: -1.5,
          boneAngles: {
            hips: 0.015,
            spine: 0.032,
            chest: 0.026,
            neck: -0.022,
            head: -0.08,
            shoulderL: 0.022,
            upperArmL: 0.35,
            forearmL: -0.38,
            handL: 0.11,
            shoulderR: -0.14,
            upperArmR: -0.7,
            forearmR: -2.44,
            handR: -0.1,
            thighL: -0.02,
            shinL: 0.01,
            footL: 0.01,
            thighR: 0.035,
            shinR: -0.015,
            footR: -0.02,
          },
        },
      ],
    },

    happyJump: {
      id: 'happyJump',
      name: 'Alegria / Comemoração',
      duration: 2.0,
      loop: true,
      keyframes: [
        {
          time: 0,
          headYaw: 0.05,
          headPitch: -0.03,
          rootOffsetY: 4,
          boneAngles: {
            hips: -0.025,
            spine: 0.025,
            chest: 0.03,
            neck: 0.015,
            head: 0.04,
            shoulderL: 0.16,
            upperArmL: 1.18,
            forearmL: 0.62,
            handL: 0.14,
            shoulderR: -0.16,
            upperArmR: -1.18,
            forearmR: -0.62,
            handR: -0.14,
            thighL: 0.08,
            shinL: -0.16,
            footL: 0.08,
            thighR: -0.08,
            shinR: 0.16,
            footR: -0.08,
          },
        },
        {
          time: 0.5,
          headYaw: -0.04,
          headPitch: -0.06,
          rootOffsetY: -7,
          boneAngles: {
            hips: 0.018,
            spine: 0.032,
            chest: 0.04,
            neck: 0.025,
            head: -0.045,
            shoulderL: 0.24,
            upperArmL: 1.56,
            forearmL: 0.42,
            handL: -0.1,
            shoulderR: -0.24,
            upperArmR: -1.56,
            forearmR: -0.42,
            handR: 0.1,
            thighL: -0.01,
            shinL: 0.01,
            footL: 0,
            thighR: 0.01,
            shinR: -0.01,
            footR: 0,
          },
        },
        {
          time: 1.0,
          headYaw: 0.07,
          headPitch: -0.02,
          rootOffsetY: 3.5,
          boneAngles: {
            hips: 0.025,
            spine: -0.015,
            chest: 0.02,
            neck: 0,
            head: 0.065,
            shoulderL: 0.18,
            upperArmL: 1.24,
            forearmL: 0.72,
            handL: 0.16,
            shoulderR: -0.18,
            upperArmR: -1.24,
            forearmR: -0.72,
            handR: -0.16,
            thighL: 0.06,
            shinL: -0.12,
            footL: 0.06,
            thighR: -0.06,
            shinR: 0.12,
            footR: -0.06,
          },
        },
        {
          time: 1.5,
          headYaw: -0.07,
          headPitch: -0.06,
          rootOffsetY: -6,
          boneAngles: {
            hips: -0.015,
            spine: 0.032,
            chest: 0.04,
            neck: 0.018,
            head: -0.055,
            shoulderL: 0.22,
            upperArmL: 1.5,
            forearmL: 0.48,
            handL: -0.08,
            shoulderR: -0.22,
            upperArmR: -1.5,
            forearmR: -0.48,
            handR: 0.08,
            thighL: -0.01,
            shinL: 0.01,
            footL: 0,
            thighR: 0.01,
            shinR: -0.01,
            footR: 0,
          },
        },
      ],
    },

    shyGreet: {
      id: 'shyGreet',
      name: 'Carinhosa / Tímida',
      duration: 3.6,
      loop: true,
      keyframes: [
        {
          time: 0,
          headYaw: 0.14,
          headPitch: 0.06,
          rootOffsetY: 0,
          boneAngles: {
            hips: 0.022,
            spine: 0.018,
            chest: 0.015,
            neck: 0.022,
            head: 0.085,
            shoulderL: 0.01,
            upperArmL: 0.24,
            forearmL: -0.76,
            handL: 0.18,
            shoulderR: -0.01,
            upperArmR: -0.24,
            forearmR: 0.76,
            handR: -0.18,
            thighL: -0.02,
            shinL: 0.01,
            footL: 0.01,
            thighR: 0.015,
            shinR: -0.005,
            footR: -0.01,
          },
        },
        {
          time: 1.8,
          headYaw: -0.1,
          headPitch: 0.04,
          rootOffsetY: -1.5,
          boneAngles: {
            hips: -0.022,
            spine: 0.024,
            chest: 0.022,
            neck: -0.018,
            head: -0.075,
            shoulderL: 0.015,
            upperArmL: 0.27,
            forearmL: -0.84,
            handL: 0.22,
            shoulderR: -0.015,
            upperArmR: -0.27,
            forearmR: 0.84,
            handR: -0.22,
            thighL: -0.015,
            shinL: 0.005,
            footL: 0.01,
            thighR: 0.025,
            shinR: -0.01,
            footR: -0.015,
          },
        },
      ],
    },
  };
}
