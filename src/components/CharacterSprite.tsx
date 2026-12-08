import { useEffect, useState } from 'react';
import { User } from 'lucide-react';

interface CharacterSpriteProps {
  src: string;
  alt: string;
  removeSolidBackdrop: boolean;
  isPortrait: boolean;
  variant?: 'sprite' | 'scene';
  className?: string;
}

const processedCache = new Map<string, string>();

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

    // Remove também bolsões internos isolados (ex.: entre fios de cabelo e braços)
    // somente quando batem estritamente com o tom azulado de estúdio.
    const POCKET_DIST_SQ = 13 * 13;
    const pocketVisited = new Uint8Array(total);
    const pocketQueue = new Int32Array(total);
    const isStudioBackdropTone = (idx: number) => {
      if (isRemoved[idx]) return false;
      const p = idx * 4;
      const r = data[p];
      const b = data[p + 2];
      return b - r >= 10 && colorDistSq(idx) <= POCKET_DIST_SQ;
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

      if (pTail >= 40) {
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
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export function CharacterSprite({
  src,
  alt,
  removeSolidBackdrop,
  isPortrait,
  variant = 'sprite',
  className = '',
}: CharacterSpriteProps) {
  const [resolvedSrc, setResolvedSrc] = useState<string>(() => {
    if (removeSolidBackdrop) {
      return processedCache.get(src) ?? src;
    }
    return src;
  });
  const [isReady, setIsReady] = useState<boolean>(() => {
    if (!removeSolidBackdrop) return true;
    return processedCache.has(src);
  });
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);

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

    setIsReady(false);
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      if (cancelled) return;
      const cutout = stripBorderBackdropToDataUrl(img);
      if (cutout) {
        processedCache.set(src, cutout);
        setResolvedSrc(cutout);
      } else {
        setResolvedSrc(src);
      }
      setIsReady(true);
    };
    img.onerror = () => {
      if (!cancelled) {
        setHasError(true);
      }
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

  const framingClass =
    variant === 'scene'
      ? isPortrait
        ? 'object-cover object-[50%_10%] scale-[1.22] origin-top'
        : 'object-cover object-[50%_15%]'
      : isPortrait
        ? 'object-cover object-[50%_12%] scale-[1.35] origin-top'
        : 'object-contain object-bottom';

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`select-none pointer-events-none transition-[transform,opacity] duration-300 ease-out drop-shadow-[0_18px_38px_rgba(11,7,24,0.72)] ${
        isReady ? 'opacity-100' : 'opacity-0'
      } ${framingClass} ${className}`}
    />
  );
}
