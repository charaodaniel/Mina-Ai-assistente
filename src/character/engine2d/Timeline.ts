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

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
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

  const eased = easeInOutCubic(localT);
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
      name: 'Respiração Natural (Idle)',
      duration: 3.6,
      loop: true,
      keyframes: [
        {
          time: 0,
          headYaw: -0.04,
          headPitch: 0.02,
          rootOffsetY: 0,
          boneAngles: {
            hips: 0.02,
            spine: 0.01,
            chest: -0.02,
            neck: 0.01,
            head: 0.03,
            shoulderL: 0.14,
            upperArmL: 0.12,
            forearmL: -0.14,
            handL: 0.04,
            shoulderR: -0.14,
            upperArmR: -0.12,
            forearmR: 0.14,
            handR: -0.04,
            thighL: 0.05,
            shinL: -0.03,
            footL: -0.02,
            thighR: -0.04,
            shinR: 0.02,
            footR: 0.02,
          },
        },
        {
          time: 1.8,
          headYaw: 0.08,
          headPitch: -0.04,
          rootOffsetY: -2,
          boneAngles: {
            hips: -0.02,
            spine: -0.01,
            chest: 0.02,
            neck: -0.01,
            head: -0.04,
            shoulderL: 0.16,
            upperArmL: 0.16,
            forearmL: -0.2,
            handL: 0.08,
            shoulderR: -0.16,
            upperArmR: -0.16,
            forearmR: 0.2,
            handR: -0.08,
            thighL: 0.03,
            shinL: -0.01,
            footL: -0.02,
            thighR: -0.06,
            shinR: 0.04,
            footR: 0.02,
          },
        },
      ],
    },

    wave: {
      id: 'wave',
      name: 'Saudação / Oi (Fofa e Suave)',
      duration: 2.6,
      loop: true,
      keyframes: [
        {
          time: 0,
          headYaw: 0.06,
          headPitch: -0.03,
          rootOffsetY: 0,
          boneAngles: {
            hips: -0.04,
            spine: 0.04,
            chest: 0.03,
            neck: 0.02,
            head: 0.08,
            shoulderL: 0.18,
            upperArmL: 0.14,
            forearmL: -0.28,
            handL: 0.1,
            shoulderR: -1.15,
            upperArmR: -0.95,
            forearmR: -1.1,
            handR: -0.15,
            thighL: 0.08,
            shinL: -0.04,
            footL: -0.04,
            thighR: -0.06,
            shinR: 0.06,
            footR: 0,
          },
        },
        {
          time: 0.65,
          headYaw: 0.16,
          headPitch: -0.06,
          rootOffsetY: -3,
          boneAngles: {
            hips: -0.06,
            spine: 0.06,
            chest: 0.04,
            neck: 0.04,
            head: 0.14,
            shoulderL: 0.2,
            upperArmL: 0.18,
            forearmL: -0.34,
            handL: 0.12,
            shoulderR: -1.25,
            upperArmR: -1.02,
            forearmR: -0.68,
            handR: 0.24,
            thighL: 0.09,
            shinL: -0.05,
            footL: -0.04,
            thighR: -0.07,
            shinR: 0.07,
            footR: 0,
          },
        },
        {
          time: 1.3,
          headYaw: 0.1,
          headPitch: -0.04,
          rootOffsetY: -1,
          boneAngles: {
            hips: -0.03,
            spine: 0.03,
            chest: 0.02,
            neck: 0.02,
            head: 0.07,
            shoulderL: 0.18,
            upperArmL: 0.14,
            forearmL: -0.28,
            handL: 0.1,
            shoulderR: -1.18,
            upperArmR: -0.98,
            forearmR: -1.24,
            handR: -0.26,
            thighL: 0.08,
            shinL: -0.04,
            footL: -0.04,
            thighR: -0.06,
            shinR: 0.06,
            footR: 0,
          },
        },
        {
          time: 1.95,
          headYaw: 0.18,
          headPitch: -0.06,
          rootOffsetY: -3,
          boneAngles: {
            hips: -0.06,
            spine: 0.06,
            chest: 0.04,
            neck: 0.04,
            head: 0.13,
            shoulderL: 0.2,
            upperArmL: 0.18,
            forearmL: -0.32,
            handL: 0.12,
            shoulderR: -1.25,
            upperArmR: -1.0,
            forearmR: -0.72,
            handR: 0.22,
            thighL: 0.09,
            shinL: -0.05,
            footL: -0.04,
            thighR: -0.07,
            shinR: 0.07,
            footR: 0,
          },
        },
      ],
    },

    walk: {
      id: 'walk',
      name: 'Caminhada Articulada',
      duration: 1.15,
      loop: true,
      keyframes: [
        {
          time: 0,
          headYaw: 0.08,
          headPitch: 0.02,
          rootOffsetY: 3,
          boneAngles: {
            hips: 0.04,
            spine: -0.03,
            chest: 0.02,
            neck: 0,
            head: -0.02,
            shoulderL: 0.15,
            upperArmL: 0.36,
            forearmL: -0.35,
            handL: 0.05,
            shoulderR: -0.15,
            upperArmR: 0.28,
            forearmR: -0.22,
            handR: -0.05,
            thighL: -0.45,
            shinL: 0.28,
            footL: 0.16,
            thighR: 0.38,
            shinR: 0.14,
            footR: -0.22,
          },
        },
        {
          time: 0.29,
          headYaw: 0.04,
          headPitch: -0.02,
          rootOffsetY: -4,
          boneAngles: {
            hips: 0.01,
            spine: 0,
            chest: 0,
            neck: 0,
            head: 0.02,
            shoulderL: 0.14,
            upperArmL: 0.04,
            forearmL: -0.22,
            handL: 0,
            shoulderR: -0.14,
            upperArmR: -0.04,
            forearmR: 0.22,
            handR: 0,
            thighL: -0.05,
            shinL: 0.08,
            footL: -0.02,
            thighR: 0.08,
            shinR: 0.56,
            footR: -0.28,
          },
        },
        {
          time: 0.58,
          headYaw: -0.06,
          headPitch: 0.02,
          rootOffsetY: 3,
          boneAngles: {
            hips: -0.04,
            spine: 0.03,
            chest: -0.02,
            neck: 0,
            head: 0.02,
            shoulderL: 0.15,
            upperArmL: -0.28,
            forearmL: -0.22,
            handL: -0.05,
            shoulderR: -0.15,
            upperArmR: -0.36,
            forearmR: 0.35,
            handR: 0.05,
            thighL: 0.38,
            shinL: 0.14,
            footL: -0.22,
            thighR: -0.45,
            shinR: 0.28,
            footR: 0.16,
          },
        },
        {
          time: 0.87,
          headYaw: -0.02,
          headPitch: -0.02,
          rootOffsetY: -4,
          boneAngles: {
            hips: -0.01,
            spine: 0,
            chest: 0,
            neck: 0,
            head: -0.02,
            shoulderL: 0.14,
            upperArmL: -0.04,
            forearmL: -0.22,
            handL: 0,
            shoulderR: -0.14,
            upperArmR: 0.04,
            forearmR: 0.22,
            handR: 0,
            thighL: 0.08,
            shinL: 0.56,
            footL: -0.28,
            thighR: -0.05,
            shinR: 0.08,
            footR: -0.02,
          },
        },
      ],
    },

    sitting: {
      id: 'sitting',
      name: 'Postura Sentada',
      duration: 3.4,
      loop: true,
      keyframes: [
        {
          time: 0,
          headYaw: 0.12,
          headPitch: 0.04,
          rootOffsetY: 62,
          boneAngles: {
            hips: -0.06,
            spine: 0.04,
            chest: 0.03,
            neck: -0.02,
            head: 0.05,
            shoulderL: 0.16,
            upperArmL: 0.26,
            forearmL: -0.68,
            handL: 0.18,
            shoulderR: -0.16,
            upperArmR: -0.26,
            forearmR: 0.68,
            handR: -0.18,
            thighL: -1.18,
            shinL: 1.24,
            footL: -0.08,
            thighR: -1.08,
            shinR: 1.15,
            footR: 0.06,
          },
        },
        {
          time: 1.7,
          headYaw: -0.08,
          headPitch: -0.03,
          rootOffsetY: 60,
          boneAngles: {
            hips: -0.04,
            spine: 0.02,
            chest: 0.05,
            neck: -0.02,
            head: -0.04,
            shoulderL: 0.18,
            upperArmL: 0.24,
            forearmL: -0.62,
            handL: 0.22,
            shoulderR: -0.18,
            upperArmR: -0.24,
            forearmR: 0.62,
            handR: -0.22,
            thighL: -1.14,
            shinL: 1.2,
            footL: -0.04,
            thighR: -1.12,
            shinR: 1.18,
            footR: 0.02,
          },
        },
      ],
    },

    talking: {
      id: 'talking',
      name: 'Conversando (Gestos Naturais)',
      duration: 2.8,
      loop: true,
      keyframes: [
        {
          time: 0,
          headYaw: -0.1,
          headPitch: -0.03,
          rootOffsetY: 0,
          boneAngles: {
            hips: 0.02,
            spine: 0.02,
            chest: -0.02,
            neck: 0.01,
            head: -0.05,
            shoulderL: 0.22,
            upperArmL: 0.3,
            forearmL: -0.95,
            handL: 0.22,
            shoulderR: -0.18,
            upperArmR: -0.22,
            forearmR: 0.72,
            handR: -0.12,
            thighL: 0.04,
            shinL: -0.02,
            footL: -0.02,
            thighR: -0.04,
            shinR: 0.02,
            footR: 0.02,
          },
        },
        {
          time: 0.9,
          headYaw: 0.14,
          headPitch: 0.04,
          rootOffsetY: -2,
          boneAngles: {
            hips: -0.02,
            spine: -0.01,
            chest: 0.03,
            neck: -0.02,
            head: 0.06,
            shoulderL: 0.18,
            upperArmL: 0.2,
            forearmL: -0.68,
            handL: 0.08,
            shoulderR: -0.26,
            upperArmR: -0.4,
            forearmR: 1.08,
            handR: -0.28,
            thighL: 0.05,
            shinL: -0.03,
            footL: -0.02,
            thighR: -0.05,
            shinR: 0.03,
            footR: 0.02,
          },
        },
        {
          time: 1.9,
          headYaw: 0.03,
          headPitch: -0.06,
          rootOffsetY: -1,
          boneAngles: {
            hips: 0.01,
            spine: 0.02,
            chest: 0.01,
            neck: 0,
            head: -0.02,
            shoulderL: 0.24,
            upperArmL: 0.34,
            forearmL: -1.04,
            handL: 0.25,
            shoulderR: -0.24,
            upperArmR: -0.34,
            forearmR: 1.0,
            handR: -0.22,
            thighL: 0.04,
            shinL: -0.02,
            footL: -0.02,
            thighR: -0.04,
            shinR: 0.02,
            footR: 0.02,
          },
        },
      ],
    },

    thinking: {
      id: 'thinking',
      name: 'Pensativa (Olhar Lateral)',
      duration: 3.2,
      loop: true,
      keyframes: [
        {
          time: 0,
          headYaw: -0.32,
          headPitch: -0.08,
          rootOffsetY: 0,
          boneAngles: {
            hips: 0.03,
            spine: 0.03,
            chest: 0.02,
            neck: -0.04,
            head: -0.14,
            shoulderL: 0.14,
            upperArmL: 0.16,
            forearmL: -0.35,
            handL: 0.1,
            shoulderR: -0.28,
            upperArmR: -0.42,
            forearmR: 2.52,
            handR: -0.18,
            thighL: 0.06,
            shinL: -0.03,
            footL: -0.03,
            thighR: -0.05,
            shinR: 0.03,
            footR: 0.02,
          },
        },
        {
          time: 1.6,
          headYaw: -0.24,
          headPitch: -0.12,
          rootOffsetY: -2,
          boneAngles: {
            hips: 0.02,
            spine: 0.04,
            chest: 0.03,
            neck: -0.03,
            head: -0.11,
            shoulderL: 0.16,
            upperArmL: 0.18,
            forearmL: -0.4,
            handL: 0.12,
            shoulderR: -0.3,
            upperArmR: -0.44,
            forearmR: 2.56,
            handR: -0.14,
            thighL: 0.05,
            shinL: -0.02,
            footL: -0.03,
            thighR: -0.06,
            shinR: 0.04,
            footR: 0.02,
          },
        },
      ],
    },

    happyJump: {
      id: 'happyJump',
      name: 'Alegria / Comemoração',
      duration: 1.8,
      loop: true,
      keyframes: [
        {
          time: 0,
          headYaw: 0.06,
          headPitch: -0.04,
          rootOffsetY: 8,
          boneAngles: {
            hips: -0.03,
            spine: 0.03,
            chest: 0.04,
            neck: 0.02,
            head: 0.05,
            shoulderL: 0.65,
            upperArmL: 0.62,
            forearmL: 0.85,
            handL: 0.18,
            shoulderR: -0.65,
            upperArmR: -0.62,
            forearmR: -0.85,
            handR: -0.18,
            thighL: 0.18,
            shinL: -0.34,
            footL: 0.16,
            thighR: -0.18,
            shinR: 0.34,
            footR: -0.16,
          },
        },
        {
          time: 0.45,
          headYaw: -0.05,
          headPitch: -0.08,
          rootOffsetY: -10,
          boneAngles: {
            hips: 0.02,
            spine: 0.04,
            chest: 0.05,
            neck: 0.03,
            head: -0.06,
            shoulderL: 1.05,
            upperArmL: 0.92,
            forearmL: 0.45,
            handL: -0.12,
            shoulderR: -1.05,
            upperArmR: -0.92,
            forearmR: -0.45,
            handR: 0.12,
            thighL: 0.03,
            shinL: -0.04,
            footL: 0.01,
            thighR: -0.03,
            shinR: 0.04,
            footR: -0.01,
          },
        },
        {
          time: 0.9,
          headYaw: 0.08,
          headPitch: -0.02,
          rootOffsetY: 6,
          boneAngles: {
            hips: 0.03,
            spine: -0.02,
            chest: 0.02,
            neck: 0,
            head: 0.08,
            shoulderL: 0.72,
            upperArmL: 0.68,
            forearmL: 0.95,
            handL: 0.2,
            shoulderR: -0.72,
            upperArmR: -0.68,
            forearmR: -0.95,
            handR: -0.2,
            thighL: 0.14,
            shinL: -0.26,
            footL: 0.12,
            thighR: -0.14,
            shinR: 0.26,
            footR: -0.12,
          },
        },
        {
          time: 1.35,
          headYaw: -0.08,
          headPitch: -0.08,
          rootOffsetY: -8,
          boneAngles: {
            hips: -0.02,
            spine: 0.04,
            chest: 0.05,
            neck: 0.02,
            head: -0.07,
            shoulderL: 1.02,
            upperArmL: 0.88,
            forearmL: 0.48,
            handL: -0.1,
            shoulderR: -1.02,
            upperArmR: -0.88,
            forearmR: -0.48,
            handR: 0.1,
            thighL: 0.04,
            shinL: -0.05,
            footL: 0.01,
            thighR: -0.04,
            shinR: 0.05,
            footR: -0.01,
          },
        },
      ],
    },

    shyGreet: {
      id: 'shyGreet',
      name: 'Carinhosa / Tímida',
      duration: 3.2,
      loop: true,
      keyframes: [
        {
          time: 0,
          headYaw: 0.16,
          headPitch: 0.08,
          rootOffsetY: 0,
          boneAngles: {
            hips: 0.03,
            spine: 0.02,
            chest: 0.02,
            neck: 0.03,
            head: 0.11,
            shoulderL: 0.06,
            upperArmL: -0.04,
            forearmL: -0.72,
            handL: 0.22,
            shoulderR: -0.06,
            upperArmR: 0.04,
            forearmR: 0.72,
            handR: -0.22,
            thighL: 0.04,
            shinL: -0.02,
            footL: -0.02,
            thighR: -0.07,
            shinR: 0.04,
            footR: 0.03,
          },
        },
        {
          time: 1.6,
          headYaw: -0.12,
          headPitch: 0.05,
          rootOffsetY: -2,
          boneAngles: {
            hips: -0.03,
            spine: 0.03,
            chest: 0.03,
            neck: -0.02,
            head: -0.09,
            shoulderL: 0.08,
            upperArmL: -0.02,
            forearmL: -0.82,
            handL: 0.26,
            shoulderR: -0.08,
            upperArmR: 0.02,
            forearmR: 0.82,
            handR: -0.26,
            thighL: 0.06,
            shinL: -0.03,
            footL: -0.03,
            thighR: -0.05,
            shinR: 0.02,
            footR: 0.03,
          },
        },
      ],
    },
  };
}
