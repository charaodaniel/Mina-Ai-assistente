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
        stiffness: 18,
        damping: 4.2,
        gravityFactor: 0.85,
        inertiaFactor: 0.062,
        maxAngle: 0.36,
      },
      {
        id: 'strandL',
        angle: 0.03,
        angularVelocity: 0,
        restAngle: 0.03,
        length: 92,
        stiffness: 22,
        damping: 4.5,
        gravityFactor: 0.92,
        inertiaFactor: 0.082,
        maxAngle: 0.48,
      },
      {
        id: 'strandR',
        angle: -0.03,
        angularVelocity: 0,
        restAngle: -0.03,
        length: 92,
        stiffness: 22,
        damping: 4.5,
        gravityFactor: 0.92,
        inertiaFactor: 0.082,
        maxAngle: 0.48,
      },
      {
        id: 'bangs',
        angle: 0,
        angularVelocity: 0,
        restAngle: 0,
        length: 34,
        stiffness: 34,
        damping: 5.8,
        gravityFactor: 0.48,
        inertiaFactor: 0.038,
        maxAngle: 0.22,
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
      // Variação orgânica sutil por mecha para não balançarem todas juntas de forma mecânica
      const breezeScale =
        strand.id === 'strandL'
          ? 1.12
          : strand.id === 'strandR'
            ? 0.92
            : strand.id === 'bangs'
              ? 0.55
              : 1.0;

      // A gravidade puxa a mecha para vertical para baixo mesmo quando a cabeça inclina
      const gravityTarget = -headWorldAngle * strand.gravityFactor;
      const targetAngle = strand.restAngle + gravityTarget + ambientBreeze * breezeScale;

      // Inércia oposta ao deslocamento horizontal da cabeça + atraso angular visível
      const inertiaTorque =
        -clampedVx * strand.inertiaFactor * 0.68 -
        clampedVAngle * 0.85 +
        Math.sin(strand.angle) * clampedVy * 0.012;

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
    { id: 'hips', name: 'Quadril (Raiz)', parentId: null, offsetX: 0, offsetY: 0, baseDir: UP, length: 38.75, angle: 0, restAngle: 0, minAngle: -0.35, maxAngle: 0.35, zOrder: 10 },
    { id: 'spine', name: 'Coluna', parentId: 'hips', offsetX: 0, offsetY: 0, baseDir: UP, length: 34.1, angle: 0, restAngle: 0, minAngle: -0.32, maxAngle: 0.32, zOrder: 11 },
    { id: 'chest', name: 'Tórax', parentId: 'spine', offsetX: 0, offsetY: 0, baseDir: UP, length: 17.98, angle: 0, restAngle: 0, minAngle: -0.28, maxAngle: 0.28, zOrder: 12 },
    { id: 'neck', name: 'Pescoço', parentId: 'chest', offsetX: 0, offsetY: 0, baseDir: UP, length: 14.88, angle: 0, restAngle: 0, minAngle: -0.38, maxAngle: 0.38, zOrder: 14 },
    { id: 'head', name: 'Cabeça', parentId: 'neck', offsetX: 0, offsetY: 0, baseDir: UP, length: 54.56, angle: 0, restAngle: 0, minAngle: -0.52, maxAngle: 0.52, zOrder: 20 },

    { id: 'shoulderL', name: 'Ombro E', parentId: 'chest', offsetX: -24.8, offsetY: 0, baseDir: DOWN, length: 0, angle: 0, restAngle: 0, minAngle: -0.6, maxAngle: 0.8, zOrder: 13 },
    { id: 'upperArmL', name: 'Braço E', parentId: 'shoulderL', offsetX: 0, offsetY: 0, baseDir: DOWN, length: 42.44, angle: 0.206, restAngle: 0.206, minAngle: -2.4, maxAngle: 2.6, zOrder: 14 },
    { id: 'forearmL', name: 'Antebraço E', parentId: 'upperArmL', offsetX: 0, offsetY: 0, baseDir: DOWN, length: 43.31, angle: 0.0251, restAngle: 0.0251, minAngle: -2.6, maxAngle: 2.6, zOrder: 15 },
    { id: 'handL', name: 'Mão E', parentId: 'forearmL', offsetX: 0, offsetY: 0, baseDir: DOWN, length: 22.74, angle: -0.039, restAngle: -0.039, minAngle: -0.95, maxAngle: 0.95, zOrder: 16 },

    { id: 'shoulderR', name: 'Ombro D', parentId: 'chest', offsetX: 24.8, offsetY: 0, baseDir: DOWN, length: 0, angle: 0, restAngle: 0, minAngle: -0.8, maxAngle: 0.6, zOrder: 13 },
    { id: 'upperArmR', name: 'Braço D', parentId: 'shoulderR', offsetX: 0, offsetY: 0, baseDir: DOWN, length: 42.44, angle: -0.206, restAngle: -0.206, minAngle: -2.6, maxAngle: 2.4, zOrder: 14 },
    { id: 'forearmR', name: 'Antebraço D', parentId: 'upperArmR', offsetX: 0, offsetY: 0, baseDir: DOWN, length: 43.31, angle: -0.0251, restAngle: -0.0251, minAngle: -2.6, maxAngle: 2.6, zOrder: 15 },
    { id: 'handR', name: 'Mão D', parentId: 'forearmR', offsetX: 0, offsetY: 0, baseDir: DOWN, length: 22.74, angle: 0.039, restAngle: 0.039, minAngle: -0.95, maxAngle: 0.95, zOrder: 16 },

    { id: 'thighL', name: 'Coxa E', parentId: 'hips', offsetX: -14.26, offsetY: 0, baseDir: DOWN, length: 76.04, angle: -0.0489, restAngle: -0.0489, minAngle: -1.3, maxAngle: 1.1, zOrder: 5 },
    { id: 'shinL', name: 'Perna E', parentId: 'thighL', offsetX: 0, offsetY: 0, baseDir: DOWN, length: 80.64, angle: 0.0182, restAngle: 0.0182, minAngle: -0.5, maxAngle: 1.8, zOrder: 6 },
    { id: 'footL', name: 'Pé E', parentId: 'shinL', offsetX: 0, offsetY: 0, baseDir: DOWN, length: 35.34, angle: 0.0308, restAngle: 0.0308, minAngle: -0.65, maxAngle: 0.65, zOrder: 7 },

    { id: 'thighR', name: 'Coxa D', parentId: 'hips', offsetX: 14.26, offsetY: 0, baseDir: DOWN, length: 76.11, angle: 0.0652, restAngle: 0.0652, minAngle: -1.1, maxAngle: 1.3, zOrder: 5 },
    { id: 'shinR', name: 'Perna D', parentId: 'thighR', offsetX: 0, offsetY: 0, baseDir: DOWN, length: 80.61, angle: -0.0498, restAngle: -0.0498, minAngle: -1.8, maxAngle: 0.5, zOrder: 6 },
    { id: 'footR', name: 'Pé D', parentId: 'shinR', offsetX: 0, offsetY: 0, baseDir: DOWN, length: 35.36, angle: -0.0505, restAngle: -0.0505, minAngle: -0.65, maxAngle: 0.65, zOrder: 7 },
  ];
}

export function createMinaDelicatePresetBindings(): RigBinding[] {
  return [
    { slot: 'hairBack', boneId: 'head', pivotX: 0.5, pivotY: 0.2418, offsetX: 0, offsetY: 0, baseRotation: 0, width: 124, height: 139.5, scale: 1, zIndex: 2, visible: true },
    { slot: 'thighL', boneId: 'thighL', pivotX: 0.5286, pivotY: 0.125, offsetX: 0, offsetY: 0, baseRotation: 0.0489, width: 43.4, height: 98.89, scale: 1, zIndex: 5, visible: true },
    { slot: 'thighR', boneId: 'thighR', pivotX: 0.4714, pivotY: 0.125, offsetX: 0, offsetY: 0, baseRotation: -0.0652, width: 44.64, height: 98.89, scale: 1, zIndex: 5, visible: true },
    { slot: 'shinL', boneId: 'shinL', pivotX: 0.5, pivotY: 0.0833, offsetX: 0, offsetY: 0, baseRotation: 0.0308, width: 35.96, height: 98.58, scale: 1, zIndex: 6, visible: true },
    { slot: 'shinR', boneId: 'shinR', pivotX: 0.5, pivotY: 0.0833, offsetX: 0, offsetY: 0, baseRotation: -0.0154, width: 34.72, height: 98.58, scale: 1, zIndex: 6, visible: true },
    { slot: 'footL', boneId: 'footL', pivotX: 0.5, pivotY: 0.1111, offsetX: 0, offsetY: 0, baseRotation: 0, width: 40.92, height: 48.36, scale: 1, zIndex: 7, visible: true },
    { slot: 'footR', boneId: 'footR', pivotX: 0.5, pivotY: 0.1111, offsetX: 0, offsetY: 0, baseRotation: 0.0351, width: 42.16, height: 48.36, scale: 1, zIndex: 7, visible: true },
    { slot: 'hips', boneId: 'hips', pivotX: 0.5, pivotY: 0.8632, offsetX: 0, offsetY: 0, baseRotation: 0, width: 75.64, height: 55.18, scale: 1, zIndex: 11, visible: true },
    { slot: 'torso', boneId: 'chest', pivotX: 0.5, pivotY: 0.5, offsetX: 0, offsetY: 15.19, baseRotation: 0, width: 49.6, height: 73.78, scale: 1, zIndex: 12, visible: true },
    { slot: 'chest', boneId: 'chest', pivotX: 0.5, pivotY: 0.5, offsetX: 0, offsetY: -1.86, baseRotation: 0, width: 49.6, height: 39.68, scale: 1, zIndex: 13, visible: true },
    { slot: 'neck', boneId: 'neck', pivotX: 0.5, pivotY: 0.75, offsetX: 0, offsetY: 0, baseRotation: 0, width: 23.56, height: 21.08, scale: 1, zIndex: 13, visible: true },
    { slot: 'upperArmL', boneId: 'upperArmL', pivotX: 0.6207, pivotY: 0.1474, offsetX: 0, offsetY: 0, baseRotation: -0.206, width: 35.96, height: 58.9, scale: 1, zIndex: 14, visible: true },
    { slot: 'forearmL', boneId: 'forearmL', pivotX: 0.6333, pivotY: 0.1474, offsetX: 0, offsetY: 0, baseRotation: -0.2311, width: 37.2, height: 58.9, scale: 1, zIndex: 15, visible: true },
    { slot: 'handL', boneId: 'handL', pivotX: 0.5814, pivotY: 0.1967, offsetX: 0, offsetY: 0, baseRotation: -0.192, width: 26.66, height: 37.82, scale: 1, zIndex: 16, visible: true },
    { slot: 'upperArmR', boneId: 'upperArmR', pivotX: 0.3793, pivotY: 0.1474, offsetX: 0, offsetY: 0, baseRotation: 0.206, width: 35.96, height: 58.9, scale: 1, zIndex: 14, visible: true },
    { slot: 'forearmR', boneId: 'forearmR', pivotX: 0.3667, pivotY: 0.1474, offsetX: 0, offsetY: 0, baseRotation: 0.2311, width: 37.2, height: 58.9, scale: 1, zIndex: 15, visible: true },
    { slot: 'handR', boneId: 'handR', pivotX: 0.4186, pivotY: 0.1967, offsetX: 0, offsetY: 0, baseRotation: 0.192, width: 26.66, height: 37.82, scale: 1, zIndex: 16, visible: true },
    { slot: 'head', boneId: 'head', pivotX: 0.5, pivotY: 0.9485, offsetX: 0, offsetY: 0, baseRotation: 0, width: 52.08, height: 57.66, scale: 1, zIndex: 20, visible: true },
    { slot: 'face', boneId: 'head', pivotX: 0.5, pivotY: 0.55, offsetX: 0, offsetY: -30, baseRotation: 0, width: 42, height: 36, scale: 1, zIndex: 21, visible: false },
    { slot: 'eyes', boneId: 'head', pivotX: 0.5, pivotY: 0.5, offsetX: 0, offsetY: -18.6, baseRotation: 0, width: 33.48, height: 8.68, scale: 1, zIndex: 21, visible: true },
    { slot: 'mouth', boneId: 'head', pivotX: 0.5, pivotY: 0.5, offsetX: 0, offsetY: -4.8, baseRotation: 0, width: 9.92, height: 4.65, scale: 1, zIndex: 21, visible: true },
    { slot: 'hairStrandL', boneId: 'head', pivotX: 0.5, pivotY: 0.0659, offsetX: -24.18, offsetY: -8.53, baseRotation: 0, width: 21.08, height: 77.5, scale: 1, zIndex: 22, visible: true },
    { slot: 'hairStrandR', boneId: 'head', pivotX: 0.5, pivotY: 0.0659, offsetX: 24.18, offsetY: -8.53, baseRotation: 0, width: 21.08, height: 77.5, scale: 1, zIndex: 22, visible: true },
    { slot: 'hairFront', boneId: 'head', pivotX: 0.5, pivotY: 0.0, offsetX: 0, offsetY: -54.56, baseRotation: 0, width: 52.08, height: 41.54, scale: 1, zIndex: 23, visible: true },
  ];
}


