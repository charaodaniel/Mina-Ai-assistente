export interface BoneDefinition {
  id: string;
  name: string;
  parentId: string | null;
  /** Deslocamento local relativo ao ponto final (ou pivô) do osso pai */
  offsetX: number;
  offsetY: number;
  /** Direção base em radianos no espaço local (0 = direita, -PI/2 = cima, +PI/2 = baixo) */
  baseDir: number;
  /** Comprimento do segmento ósseo em unidades virtuais do palco */
  length: number;
  /** Ângulo animado atual em radianos (somado ao baseDir) */
  angle: number;
  /** Ângulo de repouso */
  restAngle: number;
  minAngle: number;
  maxAngle: number;
  /** Profundidade Z para ordenação 2.5D (valores maiores ficam na frente) */
  zOrder: number;
}

export interface WorldBoneTransform {
  id: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  /** Ângulo mundial absoluto da direção do osso */
  worldAngle: number;
  /** Rotação acumulada (delta em relação à pose neutra) */
  accumulatedRotation: number;
  length: number;
  zOrder: number;
}

export class Skeleton {
  private bones: Map<string, BoneDefinition> = new Map();
  private order: string[] = [];

  constructor(initialBones?: BoneDefinition[]) {
    const source = initialBones ?? createDefaultMinaSkeletonBones();
    for (const bone of source) {
      this.addBone({ ...bone });
    }
  }

  addBone(bone: BoneDefinition): void {
    this.bones.set(bone.id, { ...bone });
    if (!this.order.includes(bone.id)) {
      this.order.push(bone.id);
    }
  }

  removeBone(id: string): boolean {
    if (id === 'hips') return false; // Raiz protegida
    const target = this.bones.get(id);
    if (!target) return false;
    // Reatribui filhos diretos para o pai do osso removido
    for (const b of this.bones.values()) {
      if (b.parentId === id) {
        b.parentId = target.parentId;
      }
    }
    this.bones.delete(id);
    this.order = this.order.filter((item) => item !== id);
    return true;
  }

  getBone(id: string): BoneDefinition | undefined {
    return this.bones.get(id);
  }

  getAllBones(): BoneDefinition[] {
    return this.order
      .map((id) => this.bones.get(id))
      .filter((b): b is BoneDefinition => Boolean(b));
  }

  setBoneAngle(id: string, angle: number, clampLimits = true): void {
    const bone = this.bones.get(id);
    if (!bone) return;
    bone.angle = clampLimits
      ? Math.max(bone.minAngle, Math.min(bone.maxAngle, angle))
      : angle;
  }

  setBoneProps(
    id: string,
    patch: Partial<Pick<BoneDefinition, 'name' | 'length' | 'offsetX' | 'offsetY' | 'zOrder' | 'parentId' | 'minAngle' | 'maxAngle'>>
  ): void {
    const bone = this.bones.get(id);
    if (!bone) return;
    Object.assign(bone, patch);
  }

  resetToRest(): void {
    for (const bone of this.bones.values()) {
      bone.angle = bone.restAngle;
    }
  }

  /**
   * Calcula Forward Kinematics (FK) de toda a hierarquia a partir de um ponto raiz no canvas.
   */
  computeWorldTransforms(
    rootX: number,
    rootY: number,
    rootScale = 1
  ): Record<string, WorldBoneTransform> {
    const result: Record<string, WorldBoneTransform> = {};

    const computeNode = (bone: BoneDefinition) => {
      if (result[bone.id]) return;

      let startX = rootX + bone.offsetX * rootScale;
      let startY = rootY + bone.offsetY * rootScale;
      let parentRot = 0;

      if (bone.parentId) {
        const parentDef = this.bones.get(bone.parentId);
        if (parentDef && !result[parentDef.id]) {
          computeNode(parentDef);
        }
        const parentWorld = result[bone.parentId];
        if (parentWorld) {
          parentRot = parentWorld.accumulatedRotation;
          // Rotaciona o offset local pelo ângulo acumulado do pai
          const cosP = Math.cos(parentRot);
          const sinP = Math.sin(parentRot);
          const ox = bone.offsetX * rootScale;
          const oy = bone.offsetY * rootScale;
          // O ponto de origem padrão do filho é a ponta do pai (ou sua base para hips/pelvis)
          const anchorX =
            bone.parentId === 'hips' && (bone.id === 'thighL' || bone.id === 'thighR')
              ? parentWorld.startX
              : parentWorld.endX;
          const anchorY =
            bone.parentId === 'hips' && (bone.id === 'thighL' || bone.id === 'thighR')
              ? parentWorld.startY
              : parentWorld.endY;

          startX = anchorX + (ox * cosP - oy * sinP);
          startY = anchorY + (ox * sinP + oy * cosP);
        }
      }

      const accumulatedRotation = parentRot + bone.angle;
      const worldAngle = bone.baseDir + accumulatedRotation;
      const len = bone.length * rootScale;
      const endX = startX + Math.cos(worldAngle) * len;
      const endY = startY + Math.sin(worldAngle) * len;

      result[bone.id] = {
        id: bone.id,
        startX,
        startY,
        endX,
        endY,
        worldAngle,
        accumulatedRotation,
        length: len,
        zOrder: bone.zOrder,
      };
    };

    for (const bone of this.getAllBones()) {
      computeNode(bone);
    }

    return result;
  }

  toJSON(): BoneDefinition[] {
    return this.getAllBones().map((b) => ({ ...b }));
  }

  static fromJSON(data: BoneDefinition[]): Skeleton {
    return new Skeleton(data);
  }
}

export function createDefaultMinaSkeletonBones(): BoneDefinition[] {
  const UP = -Math.PI / 2;
  const DOWN = Math.PI / 2;

  return [
    {
      id: 'hips',
      name: 'Quadril (Raiz)',
      parentId: null,
      offsetX: 0,
      offsetY: 0,
      baseDir: UP,
      length: 26,
      angle: 0,
      restAngle: 0,
      minAngle: -0.35,
      maxAngle: 0.35,
      zOrder: 10,
    },
    {
      id: 'spine',
      name: 'Coluna',
      parentId: 'hips',
      offsetX: 0,
      offsetY: 0,
      baseDir: UP,
      length: 44,
      angle: 0,
      restAngle: 0,
      minAngle: -0.35,
      maxAngle: 0.35,
      zOrder: 11,
    },
    {
      id: 'chest',
      name: 'Tórax',
      parentId: 'spine',
      offsetX: 0,
      offsetY: 0,
      baseDir: UP,
      length: 36,
      angle: 0,
      restAngle: 0,
      minAngle: -0.3,
      maxAngle: 0.3,
      zOrder: 12,
    },
    {
      id: 'neck',
      name: 'Pescoço',
      parentId: 'chest',
      offsetX: 0,
      offsetY: 0,
      baseDir: UP,
      length: 18,
      angle: 0,
      restAngle: 0,
      minAngle: -0.4,
      maxAngle: 0.4,
      zOrder: 14,
    },
    {
      id: 'head',
      name: 'Cabeça',
      parentId: 'neck',
      offsetX: 0,
      offsetY: 0,
      baseDir: UP,
      length: 58,
      angle: 0,
      restAngle: 0,
      minAngle: -0.55,
      maxAngle: 0.55,
      zOrder: 20,
    },
    // Braço Esquerdo (lado esquerdo do espectador = -X)
    {
      id: 'shoulderL',
      name: 'Ombro E',
      parentId: 'chest',
      offsetX: -22,
      offsetY: 8,
      baseDir: DOWN,
      length: 14,
      angle: 0.14,
      restAngle: 0.14,
      minAngle: -1.4,
      maxAngle: 1.8,
      zOrder: 8,
    },
    {
      id: 'upperArmL',
      name: 'Braço E',
      parentId: 'shoulderL',
      offsetX: 0,
      offsetY: -8,
      baseDir: DOWN,
      length: 46,
      angle: 0.12,
      restAngle: 0.12,
      minAngle: -2.8,
      maxAngle: 2.8,
      zOrder: 7,
    },
    {
      id: 'forearmL',
      name: 'Antebraço E',
      parentId: 'upperArmL',
      offsetX: 0,
      offsetY: 0,
      baseDir: DOWN,
      length: 42,
      angle: -0.1,
      restAngle: -0.1,
      minAngle: -2.8,
      maxAngle: 2.8,
      zOrder: 8,
    },
    {
      id: 'handL',
      name: 'Mão E',
      parentId: 'forearmL',
      offsetX: 0,
      offsetY: 0,
      baseDir: DOWN,
      length: 18,
      angle: 0,
      restAngle: 0,
      minAngle: -0.8,
      maxAngle: 0.8,
      zOrder: 9,
    },
    // Braço Direito (lado direito do espectador = +X)
    {
      id: 'shoulderR',
      name: 'Ombro D',
      parentId: 'chest',
      offsetX: 22,
      offsetY: 8,
      baseDir: DOWN,
      length: 14,
      angle: -0.14,
      restAngle: -0.14,
      minAngle: -1.8,
      maxAngle: 1.4,
      zOrder: 15,
    },
    {
      id: 'upperArmR',
      name: 'Braço D',
      parentId: 'shoulderR',
      offsetX: 0,
      offsetY: -8,
      baseDir: DOWN,
      length: 46,
      angle: -0.12,
      restAngle: -0.12,
      minAngle: -2.8,
      maxAngle: 2.8,
      zOrder: 16,
    },
    {
      id: 'forearmR',
      name: 'Antebraço D',
      parentId: 'upperArmR',
      offsetX: 0,
      offsetY: 0,
      baseDir: DOWN,
      length: 42,
      angle: 0.1,
      restAngle: 0.1,
      minAngle: -2.8,
      maxAngle: 2.8,
      zOrder: 17,
    },
    {
      id: 'handR',
      name: 'Mão D',
      parentId: 'forearmR',
      offsetX: 0,
      offsetY: 0,
      baseDir: DOWN,
      length: 18,
      angle: 0,
      restAngle: 0,
      minAngle: -0.8,
      maxAngle: 0.8,
      zOrder: 18,
    },
    // Perna Esquerda
    {
      id: 'thighL',
      name: 'Coxa E',
      parentId: 'hips',
      offsetX: -14,
      offsetY: 6,
      baseDir: DOWN,
      length: 62,
      angle: 0.04,
      restAngle: 0.04,
      minAngle: -1.4,
      maxAngle: 1.2,
      zOrder: 5,
    },
    {
      id: 'shinL',
      name: 'Perna E',
      parentId: 'thighL',
      offsetX: 0,
      offsetY: 0,
      baseDir: DOWN,
      length: 60,
      angle: -0.02,
      restAngle: -0.02,
      minAngle: -0.2,
      maxAngle: 2.0,
      zOrder: 6,
    },
    {
      id: 'footL',
      name: 'Pé E',
      parentId: 'shinL',
      offsetX: 0,
      offsetY: 0,
      baseDir: DOWN,
      length: 18,
      angle: -0.1,
      restAngle: -0.1,
      minAngle: -0.7,
      maxAngle: 0.7,
      zOrder: 6,
    },
    // Perna Direita
    {
      id: 'thighR',
      name: 'Coxa D',
      parentId: 'hips',
      offsetX: 14,
      offsetY: 6,
      baseDir: DOWN,
      length: 62,
      angle: -0.04,
      restAngle: -0.04,
      minAngle: -1.2,
      maxAngle: 1.4,
      zOrder: 5,
    },
    {
      id: 'shinR',
      name: 'Perna D',
      parentId: 'thighR',
      offsetX: 0,
      offsetY: 0,
      baseDir: DOWN,
      length: 60,
      angle: 0.02,
      restAngle: 0.02,
      minAngle: -2.0,
      maxAngle: 0.2,
      zOrder: 6,
    },
    {
      id: 'footR',
      name: 'Pé D',
      parentId: 'shinR',
      offsetX: 0,
      offsetY: 0,
      baseDir: DOWN,
      length: 18,
      angle: 0.1,
      restAngle: 0.1,
      minAngle: -0.7,
      maxAngle: 0.7,
      zOrder: 6,
    },
  ];
}
