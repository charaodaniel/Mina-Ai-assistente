import type {
  AppearancePatch,
  ExpressionId,
  OutfitId,
  OutfitVariationId,
  SkinId,
} from '../../src/types/mina.ts';

export const VALID_EXPRESSIONS = new Set<ExpressionId>([
  'normal',
  'happy',
  'excited',
  'smiling',
  'curious',
  'surprised',
  'shy',
  'thoughtful',
  'sad',
  'angry',
  'affectionate',
  'sleepy',
]);

const VALID_OUTFITS = new Set<OutfitId>([
  'delicate',
  'futuristic',
  'delicate-concept',
  'led-matrix',
]);

const VALID_SKINS = new Set<SkinId>([
  'base',
  'sakura-night',
  'cyber-violet',
  'tokyo-night',
]);

const VALID_VARIATIONS = new Set<OutfitVariationId>([
  'default',
  'relaxed',
  'stage',
]);

export function parseLookSpec(spec: string): AppearancePatch | undefined {
  const patch: AppearancePatch = {};
  for (const part of spec.split(/[;,]/)) {
    const [rawKey, rawVal] = part.split('=').map((s) => s.trim().toLowerCase());
    if (!rawKey || !rawVal) continue;
    if (rawKey === 'outfit' && VALID_OUTFITS.has(rawVal as OutfitId)) {
      patch.outfitId = rawVal as OutfitId;
    } else if (rawKey === 'skin' && VALID_SKINS.has(rawVal as SkinId)) {
      patch.skinId = rawVal as SkinId;
    } else if (
      rawKey === 'variation' &&
      VALID_VARIATIONS.has(rawVal as OutfitVariationId)
    ) {
      patch.outfitVariationId = rawVal as OutfitVariationId;
    } else if (
      rawKey === 'framing' &&
      (rawVal === 'full' || rawVal === 'portrait')
    ) {
      patch.framing = rawVal;
    }
  }
  return Object.keys(patch).length > 0 ? patch : undefined;
}

export function extractAndStripTags(raw: string): {
  expression?: ExpressionId;
  appearancePatch?: AppearancePatch;
  cleaned: string;
} {
  let expression: ExpressionId | undefined;
  let appearancePatch: AppearancePatch | undefined;

  const cleaned = raw
    .replace(/\[\[mood:([a-z]+)\]\]\s*/gi, (_full, rawMood: string) => {
      const candidate = rawMood.toLowerCase() as ExpressionId;
      if (VALID_EXPRESSIONS.has(candidate)) {
        expression = candidate;
      }
      return '';
    })
    .replace(/\[\[look:([^\]]+)\]\]\s*/gi, (_full, rawLook: string) => {
      const parsedLook = parseLookSpec(rawLook);
      if (parsedLook) {
        appearancePatch = { ...(appearancePatch ?? {}), ...parsedLook };
      }
      return '';
    });

  return {
    expression,
    appearancePatch,
    cleaned,
  };
}

export class StreamingTagFilter {
  private pending = '';

  push(chunk: string): {
    text: string;
    expression?: ExpressionId;
    appearancePatch?: AppearancePatch;
  } {
    this.pending += chunk;
    let out = '';
    let expression: ExpressionId | undefined;
    let appearancePatch: AppearancePatch | undefined;

    while (this.pending.length > 0) {
      const bracketIdx = this.pending.indexOf('[');
      if (bracketIdx === -1) {
        out += this.pending;
        this.pending = '';
        break;
      }

      if (bracketIdx > 0) {
        out += this.pending.slice(0, bracketIdx);
        this.pending = this.pending.slice(bracketIdx);
      }

      if (this.pending.length === 1) {
        break;
      }

      if (!this.pending.startsWith('[[')) {
        out += '[';
        this.pending = this.pending.slice(1);
        continue;
      }

      const closeIdx = this.pending.indexOf(']]');
      if (closeIdx === -1) {
        if (this.pending.length > 140) {
          out += this.pending;
          this.pending = '';
        }
        break;
      }

      const afterClose = closeIdx + 2;
      const hasTrailingSpace = this.pending[afterClose] === ' ';
      const endPos = hasTrailingSpace ? afterClose + 1 : afterClose;
      const tagSlice = this.pending.slice(0, endPos);
      this.pending = this.pending.slice(endPos);

      const extracted = extractAndStripTags(tagSlice);
      if (extracted.expression) expression = extracted.expression;
      if (extracted.appearancePatch) {
        appearancePatch = {
          ...(appearancePatch ?? {}),
          ...extracted.appearancePatch,
        };
      }
      if (extracted.cleaned) {
        out += extracted.cleaned;
      }
    }

    return { text: out, expression, appearancePatch };
  }

  flush(): {
    text: string;
    expression?: ExpressionId;
    appearancePatch?: AppearancePatch;
  } {
    if (!this.pending) {
      return { text: '' };
    }
    const extracted = extractAndStripTags(this.pending);
    this.pending = '';
    return {
      text: extracted.cleaned,
      expression: extracted.expression,
      appearancePatch: extracted.appearancePatch,
    };
  }
}
