import type { ExpressionId } from '../../types/mina';
import type { BodyPartSlot } from './AssetManager';
import type { BoneDefinition } from './Skeleton';
import type { AnimationClip } from './Timeline';

export interface RigBinding {
  slot: BodyPartSlot;
  boneId: string;
  /** Posição do pivô normalizado dentro da imagem (0..1) */
  pivotX: number;
  pivotY: number;
  /** Deslocamento local relativo à origem do osso */
  offsetX: number;
  offsetY: number;
  /** Rotação base em radianos para alinhar a arte cortada ao eixo do osso */
  baseRotation?: number;
  /** Dimensão base de desenho em unidades virtuais */
  width: number;
  height: number;
  scale: number;
  zIndex: number;
  visible: boolean;
}

export interface Head25DState {
  /** Rotação horizontal da cabeça (-1 = esquerda, 0 = frente, +1 = direita) */
  yaw: number;
  /** Inclinação vertical da cabeça (-1 = cima, +1 = baixo) */
  pitch: number;
  /** Direção do olhar (-1..+1) */
  eyeLookX: number;
  eyeLookY: number;
  /** Fechamento das pálpebras (0 = aberto, 1 = fechado) */
  blink: number;
  /** Abertura da boca para fala (0..1) */
  mouthOpen: number;
  expression: ExpressionId;
}

export interface HairStrandState {
  id: 'strandL' | 'strandR' | 'bangs' | 'hairBack';
  angle: number;
  angularVelocity: number;
  restAngle: number;
  length: number;
  stiffness: number;
  damping: number;
  gravityFactor: number;
  inertiaFactor: number;
  maxAngle: number;
}

/**
 * Simulador físico simplificado por pêndulo mola-amortecedor para mechas e cabelo.
 * Preserva integralmente o formato e comprimento da mecha (rotação rígida suave, sem deformação elástica).
 */
export class HairStrandPhysics {
  private strands: Map<HairStrandState['id'], HairStrandState> = new Map();
  private prevHeadX: number | null = null;
  private prevHeadY: number | null = null;
  private prevHeadAngle: number | null = null;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.prevHeadX = null;
    this.prevHeadY = null;
    this.prevHeadAngle = null;

    const defaults: HairStrandState[] = [
      {
        id: 'hairBack',
        angle: 0,
        angularVelocity: 0,
        restAngle: 0,
        length: 132,
        stiffness: 26,
        damping: 5.8,
        gravityFactor: 0.75,
        inertiaFactor: 0.032,
        maxAngle: 0.42,
      },
      {
        id: 'strandL',
        angle: 0.04,
        angularVelocity: 0,
        restAngle: 0.04,
        length: 92,
        stiffness: 34,
        damping: 6.2,
        gravityFactor: 0.85,
        inertiaFactor: 0.042,
        maxAngle: 0.58,
      },
      {
        id: 'strandR',
        angle: -0.04,
        angularVelocity: 0,
        restAngle: -0.04,
        length: 92,
        stiffness: 34,
        damping: 6.2,
        gravityFactor: 0.85,
        inertiaFactor: 0.042,
        maxAngle: 0.58,
      },
      {
        id: 'bangs',
        angle: 0,
        angularVelocity: 0,
        restAngle: 0,
        length: 34,
        stiffness: 52,
        damping: 7.5,
        gravityFactor: 0.4,
        inertiaFactor: 0.02,
        maxAngle: 0.25,
      },
    ];

    this.strands.clear();
    for (const s of defaults) {
      this.strands.set(s.id, s);
    }
  }

  step(
    dt: number,
    headX: number,
    headY: number,
    headWorldAngle: number,
    ambientBreeze = 0
  ): void {
    const safeDt = Math.min(0.033, Math.max(0.001, dt));

    let vx = 0;
    let vy = 0;
    let vAngle = 0;

    if (this.prevHeadX !== null && this.prevHeadY !== null && this.prevHeadAngle !== null) {
      vx = (headX - this.prevHeadX) / safeDt;
      vy = (headY - this.prevHeadY) / safeDt;
      vAngle = (headWorldAngle - this.prevHeadAngle) / safeDt;
    }

    this.prevHeadX = headX;
    this.prevHeadY = headY;
    this.prevHeadAngle = headWorldAngle;

    // Limita picos de velocidade para evitar saltos bruscos quando a cena reinicia
    const clampedVx = Math.max(-420, Math.min(420, vx));
    const clampedVy = Math.max(-420, Math.min(420, vy));
    const clampedVAngle = Math.max(-8, Math.min(8, vAngle));

    for (const strand of this.strands.values()) {
      // A gravidade puxa a mecha para vertical para baixo mesmo quando a cabeça inclina
      const gravityTarget = -headWorldAngle * strand.gravityFactor;
      const targetAngle = strand.restAngle + gravityTarget + ambientBreeze;

      // Inércia oposta ao deslocamento horizontal da cabeça + atraso angular
      const inertiaTorque =
        -clampedVx * strand.inertiaFactor * 0.14 -
        clampedVAngle * 0.45 +
        Math.sin(strand.angle) * clampedVy * 0.006;

      const springForce = (targetAngle - strand.angle) * strand.stiffness;
      const dampingForce = -strand.angularVelocity * strand.damping;

      const angularAcc = springForce + dampingForce + inertiaTorque;
      strand.angularVelocity += angularAcc * safeDt;
      strand.angle += strand.angularVelocity * safeDt;

      // Clamp físico suave preservando o formato natural
      if (strand.angle > strand.maxAngle) {
        strand.angle = strand.maxAngle;
        strand.angularVelocity *= -0.25;
      } else if (strand.angle < -strand.maxAngle) {
        strand.angle = -strand.maxAngle;
        strand.angularVelocity *= -0.25;
      }
    }
  }

  getAngle(id: HairStrandState['id']): number {
    return this.strands.get(id)?.angle ?? 0;
  }

  getSnapshot(): Record<HairStrandState['id'], number> {
    return {
      hairBack: this.getAngle('hairBack'),
      strandL: this.getAngle('strandL'),
      strandR: this.getAngle('strandR'),
      bangs: this.getAngle('bangs'),
    };
  }
}

export function createDefaultMinaRigBindings(): RigBinding[] {
  return [
    { slot: 'hairBack', boneId: 'head', pivotX: 0.5, pivotY: 0.18, offsetX: 0, offsetY: 54, width: 120, height: 150, scale: 1, zIndex: 2, visible: true },
    { slot: 'thighL', boneId: 'thighL', pivotX: 0.5, pivotY: 0.1, offsetX: 0, offsetY: 0, width: 32, height: 74, scale: 1, zIndex: 5, visible: true },
    { slot: 'thighR', boneId: 'thighR', pivotX: 0.5, pivotY: 0.1, offsetX: 0, offsetY: 0, width: 32, height: 74, scale: 1, zIndex: 5, visible: true },
    { slot: 'shinL', boneId: 'shinL', pivotX: 0.5, pivotY: 0.08, offsetX: 0, offsetY: 0, width: 24, height: 72, scale: 1, zIndex: 6, visible: true },
    { slot: 'shinR', boneId: 'shinR', pivotX: 0.5, pivotY: 0.08, offsetX: 0, offsetY: 0, width: 24, height: 72, scale: 1, zIndex: 6, visible: true },
    { slot: 'footL', boneId: 'footL', pivotX: 0.4, pivotY: 0.2, offsetX: 0, offsetY: 0, width: 28, height: 22, scale: 1, zIndex: 7, visible: true },
    { slot: 'footR', boneId: 'footR', pivotX: 0.4, pivotY: 0.2, offsetX: 0, offsetY: 0, width: 28, height: 22, scale: 1, zIndex: 7, visible: true },
    { slot: 'upperArmL', boneId: 'upperArmL', pivotX: 0.5, pivotY: 0.12, offsetX: 0, offsetY: 0, width: 22, height: 54, scale: 1, zIndex: 8, visible: true },
    { slot: 'forearmL', boneId: 'forearmL', pivotX: 0.5, pivotY: 0.1, offsetX: 0, offsetY: 0, width: 20, height: 48, scale: 1, zIndex: 9, visible: true },
    { slot: 'handL', boneId: 'handL', pivotX: 0.5, pivotY: 0.15, offsetX: 0, offsetY: 0, width: 18, height: 24, scale: 1, zIndex: 10, visible: true },
    { slot: 'hips', boneId: 'hips', pivotX: 0.5, pivotY: 0.85, offsetX: 0, offsetY: 0, width: 68, height: 54, scale: 1, zIndex: 11, visible: true },
    { slot: 'torso', boneId: 'chest', pivotX: 0.5, pivotY: 0.85, offsetX: 0, offsetY: -12, width: 64, height: 84, scale: 1, zIndex: 12, visible: true },
    { slot: 'chest', boneId: 'chest', pivotX: 0.5, pivotY: 0.5, offsetX: 0, offsetY: -22, width: 48, height: 34, scale: 1, zIndex: 13, visible: false },
    { slot: 'neck', boneId: 'neck', pivotX: 0.5, pivotY: 0.9, offsetX: 0, offsetY: 0, width: 18, height: 24, scale: 1, zIndex: 13, visible: true },
    { slot: 'upperArmR', boneId: 'upperArmR', pivotX: 0.5, pivotY: 0.12, offsetX: 0, offsetY: 0, width: 22, height: 54, scale: 1, zIndex: 15, visible: true },
    { slot: 'forearmR', boneId: 'forearmR', pivotX: 0.5, pivotY: 0.1, offsetX: 0, offsetY: 0, width: 20, height: 48, scale: 1, zIndex: 16, visible: true },
    { slot: 'handR', boneId: 'handR', pivotX: 0.5, pivotY: 0.15, offsetX: 0, offsetY: 0, width: 18, height: 24, scale: 1, zIndex: 17, visible: true },
    { slot: 'head', boneId: 'head', pivotX: 0.5, pivotY: 0.86, offsetX: 0, offsetY: 32, width: 78, height: 84, scale: 1, zIndex: 20, visible: true },
    { slot: 'face', boneId: 'head', pivotX: 0.5, pivotY: 0.55, offsetX: 0, offsetY: 32, width: 62, height: 56, scale: 1, zIndex: 21, visible: true },
    { slot: 'eyes', boneId: 'head', pivotX: 0.5, pivotY: 0.5, offsetX: 0, offsetY: -18, width: 34, height: 11, scale: 1, zIndex: 21, visible: false },
    { slot: 'mouth', boneId: 'head', pivotX: 0.5, pivotY: 0.5, offsetX: 0, offsetY: -6, width: 11, height: 6, scale: 1, zIndex: 21, visible: false },
    { slot: 'hairStrandL', boneId: 'head', pivotX: 0.5, pivotY: 0.12, offsetX: -32, offsetY: 42, width: 32, height: 102, scale: 1, zIndex: 22, visible: true },
    { slot: 'hairStrandR', boneId: 'head', pivotX: 0.5, pivotY: 0.12, offsetX: 32, offsetY: 42, width: 32, height: 102, scale: 1, zIndex: 22, visible: true },
    { slot: 'hairFront', boneId: 'head', pivotX: 0.5, pivotY: 0.25, offsetX: 0, offsetY: 56, width: 82, height: 52, scale: 1, zIndex: 23, visible: true },
  ];
}

export interface RigPackageJSON {
  schemaVersion: 1;
  character: 'mina';
  exportedAt: string;
  bones: BoneDefinition[];
  bindings: RigBinding[];
  clips: AnimationClip[];
  assets?: Partial<Record<BodyPartSlot, string>>;
}

export class Rigging {
  private bindings: Map<BodyPartSlot, RigBinding> = new Map();

  constructor(initialBindings?: RigBinding[]) {
    const source = initialBindings ?? createDefaultMinaRigBindings();
    for (const b of source) {
      this.bindings.set(b.slot, { ...b });
    }
  }

  getBinding(slot: BodyPartSlot): RigBinding | undefined {
    return this.bindings.get(slot);
  }

  getAllBindings(): RigBinding[] {
    return Array.from(this.bindings.values()).sort((a, b) => a.zIndex - b.zIndex);
  }

  updateBinding(slot: BodyPartSlot, patch: Partial<RigBinding>): void {
    const existing = this.bindings.get(slot);
    if (!existing) return;
    this.bindings.set(slot, { ...existing, ...patch, slot });
  }

  bindSlotToBone(slot: BodyPartSlot, boneId: string): void {
    this.updateBinding(slot, { boneId });
  }

  toJSON(): RigBinding[] {
    return this.getAllBindings().map((b) => ({ ...b }));
  }

  static fromJSON(bindings: RigBinding[]): Rigging {
    return new Rigging(bindings);
  }
}

export function createDefaultHead25DState(): Head25DState {
  return {
    yaw: 0,
    pitch: 0,
    eyeLookX: 0,
    eyeLookY: 0,
    blink: 0,
    mouthOpen: 0,
    expression: 'smiling',
  };
}

export const MINA_DELICATE_PNG_SOURCES: Partial<Record<BodyPartSlot, string>> = {
  hairBack: '/assets/mina-rig/delicate/hairBack.png',
  head: '/assets/mina-rig/delicate/head.png',
  eyes: '/assets/mina-rig/delicate/eyes.png',
  mouth: '/assets/mina-rig/delicate/mouth.png',
  hairFront: '/assets/mina-rig/delicate/hairFront.png',
  hairStrandL: '/assets/mina-rig/delicate/hairStrandL.png',
  hairStrandR: '/assets/mina-rig/delicate/hairStrandR.png',
  neck: '/assets/mina-rig/delicate/neck.png',
  torso: '/assets/mina-rig/delicate/torso.png',
  chest: '/assets/mina-rig/delicate/chest.png',
  hips: '/assets/mina-rig/delicate/hips.png',
  upperArmL: '/assets/mina-rig/delicate/upperArmL.png',
  forearmL: '/assets/mina-rig/delicate/forearmL.png',
  handL: '/assets/mina-rig/delicate/handL.png',
  upperArmR: '/assets/mina-rig/delicate/upperArmR.png',
  forearmR: '/assets/mina-rig/delicate/forearmR.png',
  handR: '/assets/mina-rig/delicate/handR.png',
  thighL: '/assets/mina-rig/delicate/thighL.png',
  shinL: '/assets/mina-rig/delicate/shinL.png',
  footL: '/assets/mina-rig/delicate/footL.png',
  thighR: '/assets/mina-rig/delicate/thighR.png',
  shinR: '/assets/mina-rig/delicate/shinR.png',
  footR: '/assets/mina-rig/delicate/footR.png',
};

export function createMinaDelicatePresetBones(): BoneDefinition[] {
  const UP = -Math.PI / 2;
  const DOWN = Math.PI / 2;

  return [
    { id: 'hips', name: 'Quadril (Raiz)', parentId: null, offsetX: 0, offsetY: 0, baseDir: UP, length: 27.9, angle: 0, restAngle: 0, minAngle: -0.35, maxAngle: 0.35, zOrder: 10 },
    { id: 'spine', name: 'Coluna', parentId: 'hips', offsetX: 0, offsetY: 0, baseDir: UP, length: 42.16, angle: 0, restAngle: 0, minAngle: -0.35, maxAngle: 0.35, zOrder: 11 },
    { id: 'chest', name: 'Tórax', parentId: 'spine', offsetX: 0, offsetY: 0, baseDir: UP, length: 45.26, angle: 0, restAngle: 0, minAngle: -0.3, maxAngle: 0.3, zOrder: 12 },
    { id: 'neck', name: 'Pescoço', parentId: 'chest', offsetX: 0, offsetY: 0, baseDir: UP, length: 22.32, angle: 0, restAngle: 0, minAngle: -0.4, maxAngle: 0.4, zOrder: 14 },
    { id: 'head', name: 'Cabeça', parentId: 'neck', offsetX: 0, offsetY: 0, baseDir: UP, length: 55.18, angle: 0, restAngle: 0, minAngle: -0.55, maxAngle: 0.55, zOrder: 20 },

    { id: 'shoulderL', name: 'Ombro E', parentId: 'chest', offsetX: -27.9, offsetY: 4.96, baseDir: DOWN, length: 2, angle: 0.08, restAngle: 0.08, minAngle: -1.4, maxAngle: 1.8, zOrder: 8 },
    { id: 'upperArmL', name: 'Braço E', parentId: 'shoulderL', offsetX: 0, offsetY: -2, baseDir: DOWN, length: 46.69, angle: 0.14, restAngle: 0.14, minAngle: -2.8, maxAngle: 2.8, zOrder: 7 },
    { id: 'forearmL', name: 'Antebraço E', parentId: 'upperArmL', offsetX: 0, offsetY: 0, baseDir: DOWN, length: 38.5, angle: 0.04, restAngle: 0.04, minAngle: -2.8, maxAngle: 2.8, zOrder: 8 },
    { id: 'handL', name: 'Mão E', parentId: 'forearmL', offsetX: 0, offsetY: 0, baseDir: DOWN, length: 23.07, angle: -0.05, restAngle: -0.05, minAngle: -0.9, maxAngle: 0.9, zOrder: 9 },

    { id: 'shoulderR', name: 'Ombro D', parentId: 'chest', offsetX: 27.9, offsetY: 4.96, baseDir: DOWN, length: 2, angle: -0.08, restAngle: -0.08, minAngle: -1.8, maxAngle: 1.4, zOrder: 15 },
    { id: 'upperArmR', name: 'Braço D', parentId: 'shoulderR', offsetX: 0, offsetY: -2, baseDir: DOWN, length: 46.69, angle: -0.14, restAngle: -0.14, minAngle: -2.8, maxAngle: 2.8, zOrder: 16 },
    { id: 'forearmR', name: 'Antebraço D', parentId: 'upperArmR', offsetX: 0, offsetY: 0, baseDir: DOWN, length: 38.5, angle: -0.04, restAngle: -0.04, minAngle: -2.8, maxAngle: 2.8, zOrder: 17 },
    { id: 'handR', name: 'Mão D', parentId: 'forearmR', offsetX: 0, offsetY: 0, baseDir: DOWN, length: 23.07, angle: 0.05, restAngle: 0.05, minAngle: -0.9, maxAngle: 0.9, zOrder: 18 },

    { id: 'thighL', name: 'Coxa E', parentId: 'hips', offsetX: -14.26, offsetY: 0.62, baseDir: DOWN, length: 67.59, angle: 0.02, restAngle: 0.02, minAngle: -1.4, maxAngle: 1.2, zOrder: 5 },
    { id: 'shinL', name: 'Perna E', parentId: 'thighL', offsetX: 0, offsetY: 0, baseDir: DOWN, length: 66.39, angle: -0.02, restAngle: -0.02, minAngle: -0.2, maxAngle: 2.0, zOrder: 6 },
    { id: 'footL', name: 'Pé E', parentId: 'shinL', offsetX: 0, offsetY: 0, baseDir: DOWN, length: 30.38, angle: 0, restAngle: 0, minAngle: -0.7, maxAngle: 0.7, zOrder: 7 },

    { id: 'thighR', name: 'Coxa D', parentId: 'hips', offsetX: 14.26, offsetY: 0.62, baseDir: DOWN, length: 67.59, angle: -0.02, restAngle: -0.02, minAngle: -1.2, maxAngle: 1.4, zOrder: 5 },
    { id: 'shinR', name: 'Perna D', parentId: 'thighR', offsetX: 0, offsetY: 0, baseDir: DOWN, length: 66.39, angle: 0.02, restAngle: 0.02, minAngle: -2.0, maxAngle: 0.2, zOrder: 6 },
    { id: 'footR', name: 'Pé D', parentId: 'shinR', offsetX: 0, offsetY: 0, baseDir: DOWN, length: 30.38, angle: 0, restAngle: 0, minAngle: -0.7, maxAngle: 0.7, zOrder: 7 },
  ];
}

export function createMinaDelicatePresetBindings(): RigBinding[] {
  return [
    { slot: 'hairBack', boneId: 'head', pivotX: 0.4958, pivotY: 0.1683, offsetX: 0, offsetY: 0, baseRotation: 0, width: 148.8, height: 127.1, scale: 1, zIndex: 2, visible: true },
    { slot: 'thighL', boneId: 'thighL', pivotX: 0.5106, pivotY: 0.0556, offsetX: 0, offsetY: 0, baseRotation: 0.02, width: 29.14, height: 78.12, scale: 1, zIndex: 5, visible: true },
    { slot: 'thighR', boneId: 'thighR', pivotX: 0.4894, pivotY: 0.0556, offsetX: 0, offsetY: 0, baseRotation: -0.02, width: 29.14, height: 78.12, scale: 1, zIndex: 5, visible: true },
    { slot: 'shinL', boneId: 'shinL', pivotX: 0.5, pivotY: 0.0787, offsetX: 0, offsetY: 0, baseRotation: 0.03, width: 23.56, height: 78.74, scale: 1, zIndex: 6, visible: true },
    { slot: 'shinR', boneId: 'shinR', pivotX: 0.5, pivotY: 0.0787, offsetX: 0, offsetY: 0, baseRotation: -0.03, width: 23.56, height: 78.74, scale: 1, zIndex: 6, visible: true },
    { slot: 'footL', boneId: 'footL', pivotX: 0.5143, pivotY: 0.1167, offsetX: 0, offsetY: 0, baseRotation: 0, width: 21.7, height: 37.2, scale: 1, zIndex: 7, visible: true },
    { slot: 'footR', boneId: 'footR', pivotX: 0.4857, pivotY: 0.1167, offsetX: 0, offsetY: 0, baseRotation: 0, width: 21.7, height: 37.2, scale: 1, zIndex: 7, visible: true },
    { slot: 'upperArmL', boneId: 'upperArmL', pivotX: 0.6739, pivotY: 0.129, offsetX: 0, offsetY: 0, baseRotation: -0.18, width: 28.52, height: 57.66, scale: 1, zIndex: 8, visible: true },
    { slot: 'forearmL', boneId: 'forearmL', pivotX: 0.7174, pivotY: 0.1067, offsetX: 0, offsetY: 0, baseRotation: -0.24, width: 28.52, height: 46.5, scale: 1, zIndex: 9, visible: true },
    { slot: 'handL', boneId: 'handL', pivotX: 0.72, pivotY: 0.1087, offsetX: 0, offsetY: 0, baseRotation: -0.1, width: 15.5, height: 28.52, scale: 1, zIndex: 10, visible: true },
    { slot: 'hips', boneId: 'hips', pivotX: 0.5, pivotY: 0.9549, offsetX: 0, offsetY: 0, baseRotation: 0, width: 93.0, height: 75.64, scale: 1, zIndex: 11, visible: true },
    { slot: 'torso', boneId: 'chest', pivotX: 0.5, pivotY: 0.8362, offsetX: 0, offsetY: 0, baseRotation: 0, width: 55.8, height: 71.92, scale: 1, zIndex: 12, visible: true },
    { slot: 'chest', boneId: 'chest', pivotX: 0.5, pivotY: 0.5, offsetX: 0, offsetY: -28.83, baseRotation: 0, width: 50.84, height: 36.58, scale: 1, zIndex: 13, visible: true },
    { slot: 'neck', boneId: 'neck', pivotX: 0.4722, pivotY: 0.9375, offsetX: 0, offsetY: 0, baseRotation: 0, width: 22.32, height: 29.76, scale: 1, zIndex: 13, visible: true },
    { slot: 'upperArmR', boneId: 'upperArmR', pivotX: 0.3261, pivotY: 0.129, offsetX: 0, offsetY: 0, baseRotation: 0.18, width: 28.52, height: 57.66, scale: 1, zIndex: 15, visible: true },
    { slot: 'forearmR', boneId: 'forearmR', pivotX: 0.2826, pivotY: 0.1067, offsetX: 0, offsetY: 0, baseRotation: 0.24, width: 28.52, height: 46.5, scale: 1, zIndex: 16, visible: true },
    { slot: 'handR', boneId: 'handR', pivotX: 0.28, pivotY: 0.1087, offsetX: 0, offsetY: 0, baseRotation: 0.1, width: 15.5, height: 28.52, scale: 1, zIndex: 17, visible: true },
    { slot: 'head', boneId: 'head', pivotX: 0.4884, pivotY: 0.92, offsetX: 0, offsetY: 0, baseRotation: 0, width: 53.32, height: 62.0, scale: 1, zIndex: 20, visible: true },
    { slot: 'face', boneId: 'head', pivotX: 0.5, pivotY: 0.55, offsetX: 0, offsetY: -30, baseRotation: 0, width: 42, height: 36, scale: 1, zIndex: 21, visible: false },
    { slot: 'eyes', boneId: 'head', pivotX: 0.5, pivotY: 0.5, offsetX: 0.31, offsetY: -18.29, baseRotation: 0, width: 34.1, height: 10.54, scale: 1, zIndex: 21, visible: true },
    { slot: 'mouth', boneId: 'head', pivotX: 0.5, pivotY: 0.5, offsetX: 0.31, offsetY: -5.89, baseRotation: 0, width: 10.54, height: 5.58, scale: 1, zIndex: 21, visible: true },
    { slot: 'hairStrandL', boneId: 'head', pivotX: 0.5, pivotY: 0.082, offsetX: -22.6, offsetY: -21.0, baseRotation: 0, width: 16.74, height: 37.82, scale: 1, zIndex: 22, visible: true },
    { slot: 'hairStrandR', boneId: 'head', pivotX: 0.5, pivotY: 0.082, offsetX: 22.6, offsetY: -21.0, baseRotation: 0, width: 16.74, height: 37.82, scale: 1, zIndex: 22, visible: true },
    { slot: 'hairFront', boneId: 'head', pivotX: 0.4884, pivotY: 0.0, offsetX: 0, offsetY: -57.04, baseRotation: 0, width: 53.32, height: 41.54, scale: 1, zIndex: 23, visible: true },
  ];
}

