export interface CharacterBone {
  id: string;
  name: string;
  parentId: string | null;
  length: number;
  restAngle: number; // radianos
  minAngle: number;
  maxAngle: number;
}

export interface CharacterSkeletonRig {
  bones: Record<string, CharacterBone>;
  hierarchy: string[];
}

export const MINA_CHARACTER_SKELETON: CharacterSkeletonRig = {
  bones: {
    pelvis: {
      id: 'pelvis',
      name: 'Pelvis / Base',
      parentId: null,
      length: 0.18,
      restAngle: 0,
      minAngle: -0.15,
      maxAngle: 0.15,
    },
    spine: {
      id: 'spine',
      name: 'Coluna Vertebral / Tronco',
      parentId: 'pelvis',
      length: 0.28,
      restAngle: 0,
      minAngle: -0.2,
      maxAngle: 0.2,
    },
    chest: {
      id: 'chest',
      name: 'Tórax',
      parentId: 'spine',
      length: 0.16,
      restAngle: 0,
      minAngle: -0.25,
      maxAngle: 0.25,
    },
    neck: {
      id: 'neck',
      name: 'Pescoço',
      parentId: 'chest',
      length: 0.08,
      restAngle: 0,
      minAngle: -0.35,
      maxAngle: 0.35,
    },
    head: {
      id: 'head',
      name: 'Cabeça',
      parentId: 'neck',
      length: 0.14,
      restAngle: 0,
      minAngle: -0.45,
      maxAngle: 0.45,
    },
    shoulderL: {
      id: 'shoulderL',
      name: 'Ombro Esquerdo',
      parentId: 'chest',
      length: 0.12,
      restAngle: 0,
      minAngle: -0.5,
      maxAngle: 0.8,
    },
    armL: {
      id: 'armL',
      name: 'Braço Esquerdo',
      parentId: 'shoulderL',
      length: 0.22,
      restAngle: 0,
      minAngle: -0.8,
      maxAngle: 1.2,
    },
    shoulderR: {
      id: 'shoulderR',
      name: 'Ombro Direito',
      parentId: 'chest',
      length: 0.12,
      restAngle: 0,
      minAngle: -0.8,
      maxAngle: 0.5,
    },
    armR: {
      id: 'armR',
      name: 'Braço Direito',
      parentId: 'shoulderR',
      length: 0.22,
      restAngle: 0,
      minAngle: -1.2,
      maxAngle: 0.8,
    },
    thighL: {
      id: 'thighL',
      name: 'Coxa Esquerda',
      parentId: 'pelvis',
      length: 0.26,
      restAngle: 0,
      minAngle: -0.6,
      maxAngle: 0.8,
    },
    shinL: {
      id: 'shinL',
      name: 'Canela Esquerda',
      parentId: 'thighL',
      length: 0.25,
      restAngle: 0,
      minAngle: 0.0,
      maxAngle: 1.1,
    },
    thighR: {
      id: 'thighR',
      name: 'Coxa Direita',
      parentId: 'pelvis',
      length: 0.26,
      restAngle: 0,
      minAngle: -0.8,
      maxAngle: 0.6,
    },
    shinR: {
      id: 'shinR',
      name: 'Canela Direita',
      parentId: 'thighR',
      length: 0.25,
      restAngle: 0,
      minAngle: 0.0,
      maxAngle: 1.1,
    },
  },
  hierarchy: [
    'pelvis',
    'spine',
    'chest',
    'neck',
    'head',
    'shoulderL',
    'armL',
    'shoulderR',
    'armR',
    'thighL',
    'shinL',
    'thighR',
    'shinR',
  ],
};

/**
 * Calcula os pesos de influência articular (skinning weights) para cada vértice UV (u, v)
 * permitindo que o esqueleto 2D deforme a textura de forma ultra-suave como um bone real.
 */
export function calculateBoneWeights(u: number, v: number): {
  spineWeight: number;
  headWeight: number;
  armLeftWeight: number;
  armRightWeight: number;
  legLeftWeight: number;
  legRightWeight: number;
} {
  const dx = u - 0.5;

  // Cabeça e Pescoço (v de 0.0 a 0.25)
  const headWeight = Math.max(0, 1.0 - v / 0.26) * (1.0 - Math.min(1.0, Math.abs(dx) / 0.22));

  // Tronco e Coluna (v de 0.22 a 0.60)
  const spineWeight = Math.max(0, 1.0 - Math.abs(v - 0.42) / 0.25) * (1.0 - Math.min(1.0, Math.abs(dx) / 0.28));

  // Braços (laterais)
  const armLeftWeight = (u < 0.38 && v >= 0.2 && v <= 0.58) ? smoothstep(0.38, 0.15, u) * Math.max(0, 1.0 - Math.abs(v - 0.38) / 0.2) : 0;
  const armRightWeight = (u > 0.62 && v >= 0.2 && v <= 0.58) ? smoothstep(0.62, 0.85, u) * Math.max(0, 1.0 - Math.abs(v - 0.38) / 0.2) : 0;

  // Pernas (inferior v de 0.60 a 1.0)
  const legLeftWeight = (u <= 0.52 && v > 0.52) ? (1.0 - Math.min(1.0, Math.abs(u - 0.35) / 0.22)) * Math.max(0, (v - 0.52) / 0.45) : 0;
  const legRightWeight = (u > 0.48 && v > 0.52) ? (1.0 - Math.min(1.0, Math.abs(u - 0.65) / 0.22)) * Math.max(0, (v - 0.52) / 0.45) : 0;

  return {
    spineWeight,
    headWeight,
    armLeftWeight,
    armRightWeight,
    legLeftWeight,
    legRightWeight,
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}
