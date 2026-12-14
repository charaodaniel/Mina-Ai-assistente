import type { RendererEngineId } from '../types/mina';
import { AnimationController } from './AnimationController';
import type {
  CharacterRenderConfig,
  CharacterRenderer,
  CharacterRenderSnapshot,
} from './CharacterRenderer';
import { ExpressionController } from './ExpressionController';
import { Live2DRenderer } from './renderers/Live2DRenderer';
import { Renderer3D } from './renderers/Renderer3D';
import { SpriteRenderer } from './renderers/SpriteRenderer';

export const RENDERER_CATALOG: Array<{
  id: RendererEngineId;
  label: string;
  description: string;
  supported: boolean;
}> = [
  {
    id: '2d',
    label: 'Renderização 2D (Sprites)',
    description:
      'Motor ativo padrão com transparência, animações leves e troca rápida de roupas e expressões.',
    supported: true,
  },
  {
    id: 'live2d',
    label: 'Live2D Articulado',
    description:
      'Adaptador preparado na arquitetura para modelos articulados futuros.',
    supported: false,
  },
  {
    id: '3d',
    label: 'Modelo 3D (Futuro / VRM)',
    description:
      'Adaptador preparado na arquitetura para futura cena tridimensional e modelos VRM.',
    supported: false,
  },
];

export function createCharacterRenderer(
  engineId: RendererEngineId
): CharacterRenderer {
  switch (engineId) {
    case 'live2d':
      return new Live2DRenderer();
    case '3d':
      return new Renderer3D();
    case '2d':
    default:
      return new SpriteRenderer();
  }
}

export class CharacterController {
  private renderer: CharacterRenderer;
  readonly expressions = new ExpressionController();
  readonly animations = new AnimationController();

  constructor(initialEngine: RendererEngineId = '2d') {
    this.renderer = createCharacterRenderer(initialEngine);
  }

  switchEngine(engineId: RendererEngineId, config: CharacterRenderConfig): void {
    if (this.renderer.id === engineId) {
      this.renderer.load(config);
      return;
    }
    this.renderer.destroy();
    this.renderer = createCharacterRenderer(engineId);
    this.renderer.load(config);
  }

  syncConfig(config: CharacterRenderConfig): CharacterRenderSnapshot {
    this.renderer.load(config);
    this.animations.setAnimation(config.animation);
    return this.renderer.getSnapshot();
  }

  getActiveRenderer(): CharacterRenderer {
    return this.renderer;
  }

  destroy(): void {
    this.renderer.destroy();
  }
}
