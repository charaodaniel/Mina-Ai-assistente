import type { ExpressionId, OutfitId } from '../../types/mina';
import { Animator, type AnimatorSnapshot } from './Animator';
import { AssetManager, type BodyPartSlot } from './AssetManager';
import { resolveOutfitRigPreset } from './OutfitRigPresets';
import { Renderer } from './Renderer';
import {
  createDefaultMinaRigBindings,
  createMinaDelicatePresetBindings,
  createMinaDelicatePresetBones,
  Rigging,
  type RigPackageJSON,
} from './Rigging';
import { createDefaultMinaSkeletonBones, Skeleton } from './Skeleton';
import type { AnimationClip } from './Timeline';

export type MinaPosePreset = 'standing' | 'sitting' | 'wave' | 'thinking' | 'relaxed';

export interface MinaControllerState {
  activeAnimation: string;
  expression: ExpressionId;
  pose: MinaPosePreset;
  isPlaying: boolean;
  speed: number;
  headYaw: number;
  headPitch: number;
}

type StateListener = (state: MinaControllerState) => void;

/**
 * API principal desacoplada para controle da personagem Mina (animação, expressões, poses e JSON).
 * Projetada para ser acionada pela interface ou futuramente pela camada de inteligência artificial.
 */
export class MinaController {
  readonly skeleton: Skeleton;
  readonly rigging: Rigging;
  readonly assets: AssetManager;
  readonly animator: Animator;

  private renderer: Renderer | null = null;
  private rafId = 0;
  private lastTimestamp = 0;
  private currentPose: MinaPosePreset = 'standing';
  private listeners: Set<StateListener> = new Set();

  private currentPreset: 'delicate-png' | 'vector-25d' = 'delicate-png';
  private currentOutfitId: Exclude<OutfitId, 'led-matrix'> = 'delicate';
  private outfitLoadToken = 0;

  constructor() {
    this.skeleton = new Skeleton(createMinaDelicatePresetBones());
    this.rigging = new Rigging(createMinaDelicatePresetBindings());
    this.assets = new AssetManager();
    this.animator = new Animator(this.skeleton, this.rigging);
    if (typeof window !== 'undefined') {
      void this.loadOutfitPreset('delicate');
    }
  }

  getActivePreset(): 'delicate-png' | 'vector-25d' {
    return this.currentPreset;
  }

  getActiveOutfitId(): Exclude<OutfitId, 'led-matrix'> {
    return this.currentOutfitId;
  }

  async loadOutfitPreset(outfitId?: OutfitId): Promise<void> {
    const preset = resolveOutfitRigPreset(outfitId);
    const token = ++this.outfitLoadToken;
    this.currentPreset = 'delicate-png';
    this.currentOutfitId = preset.id;

    for (const bone of preset.createBones()) {
      this.skeleton.addBone(bone);
    }
    for (const binding of preset.createBindings()) {
      this.rigging.updateBinding(binding.slot, binding);
    }

    this.assets.clearAll();
    await this.assets.importSources(preset.sources);
    if (token !== this.outfitLoadToken) return;
    this.emitState();
  }

  async loadDelicateCutoutPreset(): Promise<void> {
    await this.loadOutfitPreset('delicate');
  }

  loadVectorDefaultPreset(): void {
    this.outfitLoadToken += 1;
    this.currentPreset = 'vector-25d';
    for (const bone of createDefaultMinaSkeletonBones()) {
      this.skeleton.addBone(bone);
    }
    for (const binding of createDefaultMinaRigBindings()) {
      this.rigging.updateBinding(binding.slot, binding);
    }
    this.assets.clearAll();
    this.emitState();
  }

  attachCanvas(
    canvas: HTMLCanvasElement,
    options?: { transparentStage?: boolean; showSkeleton?: boolean }
  ): void {
    this.renderer = new Renderer(canvas);
    if (options?.transparentStage !== undefined) {
      this.renderer.setTransparentStage(options.transparentStage);
    }
    if (options?.showSkeleton !== undefined) {
      this.renderer.setShowSkeleton(options.showSkeleton);
    }
    this.startLoop();
  }

  detachCanvas(): void {
    this.stopLoop();
    this.renderer = null;
  }

  getRenderer(): Renderer | null {
    return this.renderer;
  }

  startLoop(onFrame?: (snapshot: AnimatorSnapshot) => void): void {
    this.stopLoop();
    this.lastTimestamp = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTimestamp) / 1000));
      this.lastTimestamp = now;

      const lastTransforms = this.renderer?.getLastWorldTransforms();
      const headTransform = lastTransforms?.['head'];
      this.animator.update(dt, headTransform);
      this.renderer?.render(this.animator, this.assets);

      onFrame?.(this.animator.getSnapshot());
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  stopLoop(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  playAnimation(name: string, fadeDuration = 0.28): void {
    this.animator.play(name, fadeDuration);
    if (name === 'sitting') this.currentPose = 'sitting';
    else if (name === 'wave') this.currentPose = 'wave';
    else if (name === 'thinking') this.currentPose = 'thinking';
    else this.currentPose = 'standing';
    this.emitState();
  }

  setExpression(expression: ExpressionId): void {
    this.animator.setExpression(expression);
    this.emitState();
  }

  setPose(pose: MinaPosePreset): void {
    this.currentPose = pose;
    switch (pose) {
      case 'sitting':
        this.animator.play('sitting', 0.35);
        break;
      case 'wave':
        this.animator.play('wave', 0.25);
        break;
      case 'thinking':
        this.animator.play('thinking', 0.3);
        break;
      case 'relaxed':
      case 'standing':
      default:
        this.animator.play('idle', 0.3);
        break;
    }
    this.emitState();
  }

  setHeadLook(yaw: number | null, pitch: number | null): void {
    this.animator.setManualHeadLook(yaw, pitch);
    this.emitState();
  }

  setSpeed(speed: number): void {
    this.animator.setSpeed(speed);
    this.emitState();
  }

  setMouthOpen(amount: number): void {
    this.animator.setMouthOpen(amount);
  }

  async importPartImage(slot: BodyPartSlot, file: File): Promise<string> {
    return this.assets.importFileForSlot(slot, file);
  }

  exportJSON(includeAssets = true): string {
    const pkg: RigPackageJSON = {
      schemaVersion: 1,
      character: 'mina',
      exportedAt: new Date().toISOString(),
      bones: this.skeleton.toJSON(),
      bindings: this.rigging.toJSON(),
      clips: this.animator.getClips(),
      ...(includeAssets ? { assets: this.assets.toJSON() } : {}),
    };
    return JSON.stringify(pkg, null, 2);
  }

  importJSON(rawJson: string): void {
    const parsed = JSON.parse(rawJson) as Partial<RigPackageJSON>;
    if (Array.isArray(parsed.bones) && parsed.bones.length > 0) {
      const rebuilt = Skeleton.fromJSON(parsed.bones);
      // Sincroniza ossos no skeleton atual mantendo referências
      for (const existing of this.skeleton.getAllBones()) {
        if (existing.id !== 'hips') {
          this.skeleton.removeBone(existing.id);
        }
      }
      for (const b of rebuilt.getAllBones()) {
        this.skeleton.addBone(b);
      }
    }
    if (Array.isArray(parsed.bindings) && parsed.bindings.length > 0) {
      for (const binding of parsed.bindings) {
        this.rigging.updateBinding(binding.slot, binding);
      }
    }
    if (Array.isArray(parsed.clips) && parsed.clips.length > 0) {
      this.animator.setClips(parsed.clips as AnimationClip[]);
    }
    if (parsed.assets) {
      this.assets.importSources(parsed.assets);
    }
    this.emitState();
  }

  getState(): MinaControllerState {
    const snap = this.animator.getSnapshot();
    return {
      activeAnimation: snap.clipId,
      expression: snap.headState.expression,
      pose: this.currentPose,
      isPlaying: snap.isPlaying,
      speed: snap.speed,
      headYaw: snap.headState.yaw,
      headPitch: snap.headState.pitch,
    };
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitState(): void {
    const state = this.getState();
    for (const listener of this.listeners) {
      listener(state);
    }
  }
}

export const sharedMinaController = new MinaController();

declare global {
  interface Window {
    mina?: MinaController;
  }
}

export function exposeMinaGlobalAPI(controller: MinaController = sharedMinaController): void {
  if (typeof window !== 'undefined') {
    window.mina = controller;
  }
}
