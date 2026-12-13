import { eventBus } from '../core/eventBus';
import { inferExpressionFromText } from '../core/expressionsManager';
import type { ExpressionId, SystemEventName } from '../types/mina';

export interface ExpressionResolution {
  expression: ExpressionId;
  intensity: number;
  source: 'event' | 'llm' | 'local' | 'manual' | 'fallback';
  triggerEvent?: SystemEventName | 'MANUAL';
}

const DEFAULT_SAFE_EXPRESSION: ExpressionId = 'normal';

const EXPRESSION_INTENSITY: Record<ExpressionId, number> = {
  normal: 0.4,
  smiling: 0.65,
  happy: 0.85,
  excited: 0.95,
  curious: 0.72,
  surprised: 0.9,
  shy: 0.78,
  thoughtful: 0.6,
  sleepy: 0.5,
  sad: 0.68,
  angry: 0.82,
  affectionate: 0.88,
};

export class ExpressionController {
  private current: ExpressionResolution = {
    expression: 'smiling',
    intensity: 0.65,
    source: 'event',
  };

  getState(): ExpressionResolution {
    return this.current;
  }

  applyExpression(
    expression: ExpressionId,
    source: ExpressionResolution['source'],
    triggerEvent?: SystemEventName | 'MANUAL'
  ): ExpressionResolution {
    const resolved: ExpressionResolution = {
      expression: expression || DEFAULT_SAFE_EXPRESSION,
      intensity: EXPRESSION_INTENSITY[expression] ?? 0.5,
      source,
      triggerEvent,
    };
    this.current = resolved;
    eventBus.emit('character:expression', {
      expression: resolved.expression,
      intensity: resolved.intensity,
      source: resolved.source,
    });
    return resolved;
  }

  handleUserMessage(text: string): ExpressionResolution {
    const localHint = inferExpressionFromText(text);
    const reaction: ExpressionId =
      localHint === 'sad'
        ? 'sad'
        : localHint === 'shy'
          ? 'shy'
          : localHint === 'curious'
            ? 'curious'
            : 'thoughtful';

    return this.applyExpression(reaction, 'local', 'USER_MESSAGE_RECEIVED');
  }

  handleResponseStarted(llmHint?: ExpressionId): ExpressionResolution {
    if (llmHint) {
      return this.applyExpression(llmHint, 'llm', 'AI_RESPONSE_STARTED');
    }
    return this.applyExpression('smiling', 'event', 'AI_RESPONSE_STARTED');
  }

  handleResponseReceived(
    text: string,
    llmHint?: ExpressionId
  ): ExpressionResolution {
    if (llmHint) {
      return this.applyExpression(llmHint, 'llm', 'AI_RESPONSE_RECEIVED');
    }
    try {
      const inferred = inferExpressionFromText(text);
      return this.applyExpression(inferred, 'local', 'AI_RESPONSE_RECEIVED');
    } catch {
      return this.applyExpression(
        DEFAULT_SAFE_EXPRESSION,
        'fallback',
        'AI_RESPONSE_RECEIVED'
      );
    }
  }

  handleError(): ExpressionResolution {
    return this.applyExpression('sad', 'event', 'AI_ERROR');
  }

  handleIdleTimeout(): ExpressionResolution {
    return this.applyExpression('sleepy', 'event', 'IDLE_TIMEOUT');
  }

  handleListeningStarted(): ExpressionResolution | null {
    const expr = this.current.expression;
    if (expr === 'sleepy' || expr === 'normal') {
      return this.applyExpression('curious', 'event');
    }
    return null;
  }

  handleListeningStopped(): ExpressionResolution | null {
    if (
      this.current.expression === 'curious' &&
      this.current.source === 'event' &&
      !this.current.triggerEvent
    ) {
      return this.applyExpression('smiling', 'event');
    }
    return null;
  }

  handleReturnToNeutral(): ExpressionResolution {
    return this.applyExpression(
      DEFAULT_SAFE_EXPRESSION,
      'event',
      'AI_RESPONSE_FINISHED'
    );
  }
}
