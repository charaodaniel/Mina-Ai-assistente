import type { OutfitId } from '../../types/mina';
import type { BodyPartSlot } from './AssetManager';
import type { RigBinding } from './Rigging';
import type { BoneDefinition } from './Skeleton';
import PRESETS_RAW from './OutfitRigPresetsData.json';

export interface OutfitRigPreset {
  id: Exclude<OutfitId, 'led-matrix'>;
  label: string;
  createBones: () => BoneDefinition[];
  createBindings: () => RigBinding[];
  sources: Partial<Record<BodyPartSlot, string>>;
}

type PresetKey =
  | 'delicate'
  | 'trabalho'
  | 'dia-a-dia'
  | 'noite'
  | 'dormir'
  | 'vestido-longo'
  | 'futuristic';

interface PresetDataEntry {
  bones: BoneDefinition[];
  bindings: RigBinding[];
  sources: Partial<Record<BodyPartSlot, string>>;
}

const PRESETS_DATA = PRESETS_RAW as unknown as Record<PresetKey, PresetDataEntry>;

function cloneBones(list: BoneDefinition[]): BoneDefinition[] {
  return list.map((b) => ({ ...b }));
}

function cloneBindings(list: RigBinding[]): RigBinding[] {
  return list.map((b) => ({ ...b }));
}

export const MINA_OUTFIT_RIG_PRESETS: Record<
  Exclude<OutfitId, 'led-matrix'>,
  OutfitRigPreset
> = {
  delicate: {
    id: 'delicate',
    label: 'Delicada',
    createBones: () => cloneBones(PRESETS_DATA.delicate.bones),
    createBindings: () => cloneBindings(PRESETS_DATA.delicate.bindings),
    sources: PRESETS_DATA.delicate.sources,
  },
  trabalho: {
    id: 'trabalho',
    label: 'Trabalho',
    createBones: () => cloneBones(PRESETS_DATA.trabalho.bones),
    createBindings: () => cloneBindings(PRESETS_DATA.trabalho.bindings),
    sources: PRESETS_DATA.trabalho.sources,
  },
  'dia-a-dia': {
    id: 'dia-a-dia',
    label: 'Dia a Dia',
    createBones: () => cloneBones(PRESETS_DATA['dia-a-dia'].bones),
    createBindings: () => cloneBindings(PRESETS_DATA['dia-a-dia'].bindings),
    sources: PRESETS_DATA['dia-a-dia'].sources,
  },
  noite: {
    id: 'noite',
    label: 'Noite',
    createBones: () => cloneBones(PRESETS_DATA.noite.bones),
    createBindings: () => cloneBindings(PRESETS_DATA.noite.bindings),
    sources: PRESETS_DATA.noite.sources,
  },
  dormir: {
    id: 'dormir',
    label: 'Dormir',
    createBones: () => cloneBones(PRESETS_DATA.dormir.bones),
    createBindings: () => cloneBindings(PRESETS_DATA.dormir.bindings),
    sources: PRESETS_DATA.dormir.sources,
  },
  'delicate-full': {
    id: 'delicate-full',
    label: 'Vestido Longo',
    createBones: () => cloneBones(PRESETS_DATA['vestido-longo'].bones),
    createBindings: () => cloneBindings(PRESETS_DATA['vestido-longo'].bindings),
    sources: PRESETS_DATA['vestido-longo'].sources,
  },
  'delicate-concept': {
    id: 'delicate-concept',
    label: 'Vestido Conceito',
    createBones: () => cloneBones(PRESETS_DATA['vestido-longo'].bones),
    createBindings: () => cloneBindings(PRESETS_DATA['vestido-longo'].bindings),
    sources: PRESETS_DATA['vestido-longo'].sources,
  },
  futuristic: {
    id: 'futuristic',
    label: 'Futurista',
    createBones: () => cloneBones(PRESETS_DATA.futuristic.bones),
    createBindings: () => cloneBindings(PRESETS_DATA.futuristic.bindings),
    sources: PRESETS_DATA.futuristic.sources,
  },
};

export function resolveOutfitRigPreset(outfitId?: OutfitId): OutfitRigPreset {
  if (!outfitId || outfitId === 'led-matrix') {
    return MINA_OUTFIT_RIG_PRESETS.delicate;
  }
  return MINA_OUTFIT_RIG_PRESETS[outfitId] ?? MINA_OUTFIT_RIG_PRESETS.delicate;
}
