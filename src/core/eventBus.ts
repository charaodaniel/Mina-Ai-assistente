import type {
  AccessoryId,
  CharacterAnimationState,
  ChatMessage,
  ExpressionId,
  OutfitId,
  OutfitVariationId,
  SkinId,
  SystemEventName,
  TouchRegion,
} from '../types/mina';

export interface EventPayloads {
  USER_MESSAGE_RECEIVED: { text: string; timestamp: number };
  AI_RESPONSE_STARTED: { messageId: string; streaming: boolean };
  AI_RESPONSE_RECEIVED: {
    messageId: string;
    text: string;
    expression?: ExpressionId;
  };
  AI_RESPONSE_FINISHED: {
    messageId: string;
    expression: ExpressionId;
  };
  AI_ERROR: { error: string };
  IDLE_TIMEOUT: { idleMs: number };

  'character:expression': {
    expression: ExpressionId;
    intensity: number;
    source: 'event' | 'llm' | 'local' | 'manual' | 'fallback';
  };
  'character:animation': {
    animation: CharacterAnimationState;
  };
  'character:appearance': {
    appearance: OutfitId;
  };
  'character:outfit': {
    outfit: OutfitVariationId;
  };
  'character:accessories': {
    accessories: AccessoryId[];
  };
  'character:skin': {
    skin: SkinId;
  };
  'character:touch-reaction': {
    id: string;
    region: TouchRegion;
    expression: ExpressionId;
    animation: CharacterAnimationState;
    visualOnly: boolean;
    streakCount: number;
    text?: string;
  };

  'dialogue:message': ChatMessage;
  'dialogue:typing': {
    active: boolean;
  };
}

export type MinaEventKey = keyof EventPayloads;
type Listener<K extends MinaEventKey> = (payload: EventPayloads[K]) => void;

class MinaEventBus {
  private listeners = new Map<MinaEventKey, Set<Listener<MinaEventKey>>>();

  on<K extends MinaEventKey>(event: K, listener: Listener<K>): () => void {
    let bucket = this.listeners.get(event);
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(event, bucket);
    }
    const wrapped = listener as Listener<MinaEventKey>;
    bucket.add(wrapped);

    return () => {
      bucket?.delete(wrapped);
    };
  }

  emit<K extends MinaEventKey>(event: K, payload: EventPayloads[K]): void {
    const bucket = this.listeners.get(event);
    if (!bucket) return;
    bucket.forEach((fn) => {
      try {
        fn(payload);
      } catch {
        // Isolamento entre ouvintes para um módulo nunca derrubar outro
      }
    });
  }

  emitSystemEvent<E extends SystemEventName>(
    event: E,
    payload: EventPayloads[E]
  ): void {
    this.emit(event, payload);
  }
}

export const eventBus = new MinaEventBus();
