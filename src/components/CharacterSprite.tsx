import { useCallback, useEffect, useState } from 'react';
import { User } from 'lucide-react';
import { LiveMeshSprite } from '../character/LiveMeshSprite';
import type {
  AnimationIntensity,
  CharacterAnimationState,
  ExpressionId,
  IdleBodyState,
  InteractionState,
  ListeningMicroState,
  PersonalityTemperament,
  TouchImpulse,
  TouchRegion,
} from '../types/mina';

interface CharacterSpriteProps {
  src: string;
  alt: string;
  removeSolidBackdrop: boolean;
  isPortrait: boolean;
  variant?: 'sprite' | 'scene';
  liveMotion?: boolean;
  animationState?: CharacterAnimationState;
  interactionState?: InteractionState;
  activeExpression?: ExpressionId;
  temperament?: PersonalityTemperament;
  idleBodyState?: IdleBodyState;
  idleSideBias?: -1 | 1;
  listeningMicroState?: ListeningMicroState;
  listeningSideBias?: -1 | 1;
  listeningAudioLevel?: number;
  speechAmplitude?: number;
  animationIntensity?: AnimationIntensity;
  touchImpulse?: TouchImpulse | null;
  walkProgress?: number;
  walkStridePhase?: number;
  walkFacing?: 1 | -1;
  className?: string;
}

interface AlphaMask {
  w: number;
  h: number;
  aspect: number;
  alpha: Uint8Array;
}

const processedCache = new Map<string, string>();
const alphaMaskCache = new Map<string, AlphaMask>();

const MASK_W = 64;
const MASK_H = 84;

function captureAlphaMask(
  srcKey: string,
  data: Uint8ClampedArray,
  w: number,
  h: number
): void {
  const alpha = new Uint8Array(MASK_W * MASK_H);
  for (let my = 0; my < MASK_H; my += 1) {
    const sy = Math.min(h - 1, Math.floor(((my + 0.5) / MASK_H) * h));
    for (let mx = 0; mx < MASK_W; mx += 1) {
      const sx = Math.min(w - 1, Math.floor(((mx + 0.5) / MASK_W) * w));
      alpha[my * MASK_W + mx] = data[(sy * w + sx) * 4 + 3];
    }
  }
  alphaMaskCache.set(srcKey, {
    w: MASK_W,
    h: MASK_H,
    aspect: w / Math.max(1, h),
    alpha,
  });
}

function classifyCharacterRegion(u: number, v: number): TouchRegion {
  const dx = Math.abs(u - 0.5);

  if (v < 0.095) {
    return dx >= 0.055 ? 'hair' : 'head';
  }
  if (v <= 0.215) {
    if (dx < 0.082) return 'face';
    return 'hair';
  }
  if (v <= 0.47 && dx >= 0.14) {
    return v < 0.34 ? 'hair' : 'shoulders';
  }
  if (v <= 0.54 && dx >= 0.095) {
    return 'shoulders';
  }
  if (v <= 0.60) {
    return 'body';
  }
  return 'other';
}

export interface StageHitTestResult {
  region: TouchRegion;
  hitCharacter: boolean;
  u: number;
  v: number;
}

export function hitTestMinaStage(
  clientX: number,
  clientY: number
): StageHitTestResult {
  if (typeof document === 'undefined') {
    return { region: 'empty', hitCharacter: false, u: 0.5, v: 0.5 };
  }

  const target = document.querySelector<HTMLElement>(
    '[data-mina-hit-target="true"]'
  );
  if (!target) {
    return { region: 'empty', hitCharacter: false, u: 0.5, v: 0.5 };
  }

  const rect = target.getBoundingClientRect();
  if (rect.width <= 1 || rect.height <= 1) {
    return { region: 'empty', hitCharacter: false, u: 0.5, v: 0.5 };
  }

  if (target.dataset.minaLed === 'true') {
    const inside =
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom;
    const u = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    return {
      region: inside ? 'face' : 'empty',
      hitCharacter: inside,
      u,
      v,
    };
  }

  const maskKey = target.dataset.minaMaskKey ?? '';
  const mask = alphaMaskCache.get(maskKey);
  const isPortrait = target.dataset.minaPortrait === '1';
  const imgAspect = mask?.aspect ?? 0.75;

  let u = 0.5;
  let v = 0.5;

  if (isPortrait) {
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return { region: 'empty', hitCharacter: false, u: 0.5, v: 0.5 };
    }
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    const boxAspect = rect.width / rect.height;
    if (boxAspect > imgAspect) {
      const visibleV = imgAspect / boxAspect;
      u = nx;
      v = 0.12 * (1 - visibleV) + ny * visibleV;
    } else {
      const visibleU = boxAspect / imgAspect;
      u = 0.5 * (1 - visibleU) + nx * visibleU;
      v = ny;
    }
  } else {
    let drawW = rect.width;
    let drawH = rect.height;
    let drawLeft = rect.left;
    let drawTop = rect.top;

    if (target.tagName.toLowerCase() === 'img') {
      const fit = Math.min(rect.width / imgAspect, rect.height);
      drawH = fit;
      drawW = fit * imgAspect;
      drawLeft = rect.left + (rect.width - drawW) / 2;
      drawTop = rect.bottom - drawH;
    }

    u = (clientX - drawLeft) / Math.max(1, drawW);
    v = (clientY - drawTop) / Math.max(1, drawH);
  }

  if (target.dataset.minaFacing === '-1') {
    u = 1.0 - u;
  }

  if (u < 0 || u > 1 || v < 0 || v > 1) {
    return {
      region: 'empty',
      hitCharacter: false,
      u: Math.max(0, Math.min(1, u)),
      v: Math.max(0, Math.min(1, v)),
    };
  }

  if (mask) {
    const mx = Math.min(mask.w - 1, Math.max(0, Math.floor(u * mask.w)));
    const my = Math.min(mask.h - 1, Math.max(0, Math.floor(v * mask.h)));
    const a = mask.alpha[my * mask.w + mx];
    if (a < 52) {
      return { region: 'empty', hitCharacter: false, u, v };
    }
  }

  return {
    region: classifyCharacterRegion(u, v),
    hitCharacter: true,
    u,
    v,
  };
}

/**
 * Remove o fundo uniforme conectado às bordas da imagem e bolsões isolados idênticos
 * ao tom azul-lilás escuro de estúdio, preservando detalhes escuros da roupa e dos olhos.
 */
function stripBorderBackdropToDataUrl(
  img: HTMLImageElement
): string | null {
  try {
    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, w, h);
    const imageData = ctx.getImageData(0, 0, w, h);
    const data = imageData.data;

    // Amostra a cor média dos 4 cantos para identificar o fundo uniforme
    const cornerOffsets = [
      0,
      (w - 1) * 4,
      (h - 1) * w * 4,
      ((h - 1) * w + (w - 1)) * 4,
    ];
    let bgR = 0;
    let bgG = 0;
    let bgB = 0;
    for (const off of cornerOffsets) {
      bgR += data[off];
      bgG += data[off + 1];
      bgB += data[off + 2];
    }
    bgR /= 4;
    bgG /= 4;
    bgB /= 4;

    const total = w * h;
    const visited = new Uint8Array(total);
    const isRemoved = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const colorDistSq = (idx: number) => {
      const p = idx * 4;
      const dr = data[p] - bgR;
      const dg = data[p + 1] - bgG;
      const db = data[p + 2] - bgB;
      return dr * dr + dg * dg + db * db;
    };

    const HARD_DIST_SQ = 28 * 28;

    const enqueueIfBg = (idx: number) => {
      if (visited[idx]) return;
      visited[idx] = 1;
      if (colorDistSq(idx) <= HARD_DIST_SQ) {
        isRemoved[idx] = 1;
        queue[tail++] = idx;
      }
    };

    for (let x = 0; x < w; x += 1) {
      enqueueIfBg(x);
      enqueueIfBg((h - 1) * w + x);
    }
    for (let y = 1; y < h - 1; y += 1) {
      enqueueIfBg(y * w);
      enqueueIfBg(y * w + (w - 1));
    }

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % w;
      const y = (idx - x) / w;

      if (x > 0) enqueueIfBg(idx - 1);
      if (x < w - 1) enqueueIfBg(idx + 1);
      if (y > 0) enqueueIfBg(idx - w);
      if (y < h - 1) enqueueIfBg(idx + w);
    }

    // Remove também bolsões internos isolados (ex.: entre fios de cabelo, braços e pernas)
    // somente quando batem estritamente com o tom azulado de estúdio.
    const POCKET_DIST_SQ = 15 * 15;
    const minBlueLead = bgB - bgR >= 25 ? 18 : 10;
    const pocketVisited = new Uint8Array(total);
    const pocketQueue = new Int32Array(total);
    const isStudioBackdropTone = (idx: number) => {
      if (isRemoved[idx]) return false;
      const p = idx * 4;
      const r = data[p];
      const b = data[p + 2];
      return b - r >= minBlueLead && colorDistSq(idx) <= POCKET_DIST_SQ;
    };

    for (let i = 0; i < total; i += 1) {
      if (pocketVisited[i] || !isStudioBackdropTone(i)) continue;
      let pHead = 0;
      let pTail = 0;
      pocketVisited[i] = 1;
      pocketQueue[pTail++] = i;

      while (pHead < pTail) {
        const idx = pocketQueue[pHead++];
        const x = idx % w;
        const y = (idx - x) / w;
        const neighbors = [
          x > 0 ? idx - 1 : -1,
          x < w - 1 ? idx + 1 : -1,
          y > 0 ? idx - w : -1,
          y < h - 1 ? idx + w : -1,
        ];
        for (const n of neighbors) {
          if (n >= 0 && !pocketVisited[n] && isStudioBackdropTone(n)) {
            pocketVisited[n] = 1;
            pocketQueue[pTail++] = n;
          }
        }
      }

      if (pTail >= 20) {
        for (let k = 0; k < pTail; k += 1) {
          isRemoved[pocketQueue[k]] = 1;
        }
      }
    }

    for (let i = 0; i < total; i += 1) {
      if (isRemoved[i]) {
        data[i * 4 + 3] = 0;
      }
    }

    // Feathering de 1px na borda entre pixel sólido e pixel removido
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        const idx = y * w + x;
        if (isRemoved[idx]) continue;

        const hasRemovedNeighbor =
          isRemoved[idx - 1] ||
          isRemoved[idx + 1] ||
          isRemoved[idx - w] ||
          isRemoved[idx + w];

        if (hasRemovedNeighbor) {
          const dist = Math.sqrt(colorDistSq(idx));
          if (dist < 46) {
            const factor = Math.max(0, Math.min(1, (dist - 18) / 28));
            data[idx * 4 + 3] = Math.round(data[idx * 4 + 3] * factor);
          }
        }
      }
    }

    ctx.putImageData(imageData, 0, 0);
    captureAlphaMask(img.getAttribute('src') || img.src, data, w, h);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

const inflightPreloads = new Set<string>();

export function preloadCharacterCutout(src: string): void {
  if (typeof window === 'undefined' || !src) return;
  if (processedCache.has(src) || inflightPreloads.has(src)) return;

  inflightPreloads.add(src);
  const img = new Image();

  let isCrossOrigin = false;
  try {
    const parsed = new URL(src, window.location.href);
    isCrossOrigin = parsed.origin !== window.location.origin;
  } catch {
    isCrossOrigin = false;
  }

  if (isCrossOrigin) {
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
  }

  img.onload = () => {
    inflightPreloads.delete(src);
    const cutout = stripBorderBackdropToDataUrl(img);
    if (cutout) {
      processedCache.set(src, cutout);
      const maskFromImg = alphaMaskCache.get(img.src);
      if (maskFromImg) {
        alphaMaskCache.set(src, maskFromImg);
      }
    }
  };
  img.onerror = () => {
    inflightPreloads.delete(src);
  };
  img.src = src;
}

export function CharacterSprite({
  src,
  alt,
  removeSolidBackdrop,
  isPortrait,
  variant = 'sprite',
  liveMotion = false,
  animationState = 'idle',
  interactionState = 'idle',
  activeExpression = 'normal',
  temperament = 'warm',
  idleBodyState = 'relaxed-stance',
  idleSideBias = 1,
  listeningMicroState = 'attentive-focus',
  listeningSideBias = 1,
  listeningAudioLevel = 0,
  speechAmplitude = 0,
  animationIntensity = 'normal',
  touchImpulse = null,
  walkProgress = 0,
  walkStridePhase = 0,
  walkFacing = 1,
  className = '',
}: CharacterSpriteProps) {
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(() => {
    if (removeSolidBackdrop) {
      return processedCache.get(src) ?? null;
    }
    return src;
  });
  const [isReady, setIsReady] = useState<boolean>(() => {
    if (!removeSolidBackdrop) return true;
    return processedCache.has(src);
  });
  const [hasError, setHasError] = useState(false);
  const [meshFallback, setMeshFallback] = useState(false);

  const handleMeshFallback = useCallback(() => {
    setMeshFallback(true);
  }, []);

  useEffect(() => {
    setHasError(false);
    setMeshFallback(false);

    if (!removeSolidBackdrop) {
      setResolvedSrc(src);
      setIsReady(true);
      return;
    }

    const cached = processedCache.get(src);
    if (cached) {
      setResolvedSrc(cached);
      setIsReady(true);
      return;
    }

    setResolvedSrc(null);
    setIsReady(false);
    let cancelled = false;
    const img = new Image();

    let isCrossOrigin = false;
    try {
      const parsed = new URL(src, window.location.href);
      isCrossOrigin = parsed.origin !== window.location.origin;
    } catch {
      isCrossOrigin = false;
    }

    if (isCrossOrigin) {
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
    }

    img.onload = () => {
      if (cancelled) return;
      const cutout = stripBorderBackdropToDataUrl(img);
      if (cutout) {
        processedCache.set(src, cutout);
        const maskFromImg = alphaMaskCache.get(img.src);
        if (maskFromImg) {
          alphaMaskCache.set(src, maskFromImg);
        }
        setResolvedSrc(cutout);
      } else {
        setResolvedSrc(src);
      }
      setIsReady(true);
    };
    img.onerror = () => {
      if (cancelled) return;
      // Tenta exibir a imagem original diretamente caso o pré-processamento offscreen falhe
      setResolvedSrc(src);
      setIsReady(true);
    };
    img.src = src;

    return () => {
      cancelled = true;
    };
  }, [removeSolidBackdrop, src]);

  if (hasError) {
    return (
      <div className="flex h-[320px] w-[240px] flex-col items-center justify-center gap-3 rounded-2xl border border-[#C4A7FF]/20 bg-[#120D24]/80 p-6 text-center backdrop-blur-xl">
        <User className="h-12 w-12 text-[#C4A7FF]/75" aria-hidden="true" />
        <p className="font-display text-base font-semibold text-[#F5F0FF]">
          Mina
        </p>
      </div>
    );
  }

  if (!resolvedSrc) {
    return null;
  }

  const framingClass =
    variant === 'scene'
      ? isPortrait
        ? 'object-cover object-[50%_10%] scale-[1.22] origin-top'
        : 'object-cover object-[50%_15%]'
      : isPortrait
        ? 'object-cover object-[50%_12%] scale-[1.35] origin-top'
        : 'object-contain object-bottom';

  if (liveMotion && variant === 'sprite' && !meshFallback && isReady) {
    return (
      <LiveMeshSprite
        src={resolvedSrc}
        maskKey={src}
        alt={alt}
        isPortrait={isPortrait}
        animationState={animationState}
        interactionState={interactionState}
        activeExpression={activeExpression}
        temperament={temperament}
        idleBodyState={idleBodyState}
        idleSideBias={idleSideBias}
        listeningMicroState={listeningMicroState}
        listeningSideBias={listeningSideBias}
        listeningAudioLevel={listeningAudioLevel}
        speechAmplitude={speechAmplitude}
        animationIntensity={animationIntensity}
        touchImpulse={touchImpulse}
        walkProgress={walkProgress}
        walkStridePhase={walkStridePhase}
        walkFacing={walkFacing}
        className={className}
        onFallback={handleMeshFallback}
      />
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      data-mina-hit-target={variant === 'sprite' ? 'true' : undefined}
      data-mina-mask-key={src}
      data-mina-portrait={isPortrait ? '1' : '0'}
      data-mina-facing={walkFacing ? String(walkFacing) : '1'}
      onError={() => setHasError(true)}
      className={`select-none pointer-events-none transition-[transform,opacity] duration-300 ease-out drop-shadow-[0_18px_38px_rgba(11,7,24,0.72)] ${
        isReady ? 'opacity-100' : 'opacity-0'
      } ${framingClass} ${className}`}
    />
  );
}
