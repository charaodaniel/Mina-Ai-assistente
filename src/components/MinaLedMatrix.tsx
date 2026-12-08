import { useEffect, useRef } from 'react';
import type { LipSyncMouthState } from '../lip-sync/LipSyncEngine';
import type { ExpressionId, InteractionState } from '../types/mina';

interface MinaLedMatrixProps {
  expression: ExpressionId;
  interactionState: InteractionState;
  ambientMotion: boolean;
  speechAmplitude?: number;
  mouthState?: LipSyncMouthState;
}

const GRID_W = 64;
const GRID_H = 48;
const CELL_SIZE = 10;

const MATRIX_COLORS = {
  off: '#17202b',
  white: '#f5dfff',
  pink: '#ff91c8',
  purple: '#bd8aff',
  blue: '#8cd9ff',
  dark: '#62417f',
} as const;

type MatrixColorKey = keyof typeof MATRIX_COLORS;

export function MinaLedMatrix({
  expression,
  interactionState,
  ambientMotion,
  speechAmplitude = 0,
  mouthState = 'closed',
}: MinaLedMatrixProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const eyeOffsetRef = useRef({ x: 0, y: 0 });
  const expressionRef = useRef(expression);
  const interactionRef = useRef(interactionState);
  const motionRef = useRef(ambientMotion);
  const amplitudeRef = useRef(speechAmplitude);
  const mouthRef = useRef(mouthState);

  expressionRef.current = expression;
  interactionRef.current = interactionState;
  motionRef.current = ambientMotion;
  amplitudeRef.current = speechAmplitude;
  mouthRef.current = mouthState;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    let frame = 0;
    let blink = 0;
    let nextBlink = 160;
    let rafId = 0;

    let grid: Array<Array<string | null>> = [];

    const createGrid = () => {
      grid = Array.from({ length: GRID_H }, () => Array(GRID_W).fill(null));
    };

    const pixel = (
      x: number,
      y: number,
      color: MatrixColorKey | string = 'white'
    ) => {
      const px = Math.round(x);
      const py = Math.round(y);
      if (px >= 0 && px < GRID_W && py >= 0 && py < GRID_H) {
        grid[py][px] =
          color in MATRIX_COLORS
            ? MATRIX_COLORS[color as MatrixColorKey]
            : color;
      }
    };

    const ellipse = (
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      color: MatrixColorKey
    ) => {
      for (let y = -ry; y <= ry; y += 1) {
        for (let x = -rx; x <= rx; x += 1) {
          if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1) {
            pixel(cx + x, cy + y, color);
          }
        }
      }
    };

    const line = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      color: MatrixColorKey
    ) => {
      let cx = Math.round(x1);
      let cy = Math.round(y1);
      const tx = Math.round(x2);
      const ty = Math.round(y2);
      const dx = Math.abs(tx - cx);
      const dy = Math.abs(ty - cy);
      const sx = cx < tx ? 1 : -1;
      const sy = cy < ty ? 1 : -1;
      let err = dx - dy;

      while (true) {
        pixel(cx, cy, color);
        if (cx === tx && cy === ty) break;
        const e2 = 2 * err;
        if (e2 > -dy) {
          err -= dy;
          cx += sx;
        }
        if (e2 < dx) {
          err += dx;
          cy += sy;
        }
      }
    };

    const drawEye = (
      cx: number,
      cy: number,
      offsetX: number,
      offsetY: number,
      closed: boolean,
      expr: ExpressionId
    ) => {
      if (closed) {
        if (
          expr === 'happy' ||
          expr === 'smiling' ||
          expr === 'excited' ||
          expr === 'affectionate'
        ) {
          line(cx - 5, cy + 1, cx, cy - 2, 'pink');
          line(cx, cy - 2, cx + 5, cy + 1, 'pink');
        } else {
          line(cx - 5, cy, cx, cy + 1, 'pink');
          line(cx, cy + 1, cx + 5, cy, 'pink');
        }
        return;
      }

      const ry =
        expr === 'surprised'
          ? 9
          : expr === 'sleepy'
            ? 5
            : expr === 'angry'
              ? 7
              : 8;
      ellipse(cx, cy, 6, ry, 'purple');
      ellipse(cx, cy, 4, Math.max(3, ry - 2), 'white');
      ellipse(cx + offsetX, cy + offsetY, 3, Math.min(4, ry - 2), 'purple');
      pixel(cx + offsetX, cy + offsetY, 'dark');
      pixel(cx + offsetX - 1, cy + offsetY - 2, 'white');
      pixel(cx + offsetX + 1, cy + offsetY + 2, 'pink');
    };

    const drawMouth = (expr: ExpressionId, state: InteractionState, f: number) => {
      const x = 32;
      const y = 34;

      if (state === 'speaking') {
        const amp = amplitudeRef.current;
        const mouth = mouthRef.current;
        if (amp > 0.03) {
          if (mouth === 'open') {
            ellipse(x, y + 1, 4, 3, 'pink');
          } else if (mouth === 'medium') {
            ellipse(x, y + 1, 3, 2, 'pink');
          } else if (mouth === 'small') {
            line(x - 3, y, x, y + 1, 'pink');
            line(x, y + 1, x + 3, y, 'pink');
          } else {
            line(x - 3, y, x + 3, y, 'pink');
          }
          return;
        }
        if (Math.floor(f / 10) % 2 === 0) {
          ellipse(x, y + 1, 3, 2, 'pink');
          return;
        }
      }

      if (
        expr === 'happy' ||
        expr === 'smiling' ||
        expr === 'excited' ||
        expr === 'affectionate'
      ) {
        line(x - 4, y - 1, x, y + 2, 'pink');
        line(x, y + 2, x + 4, y - 1, 'pink');
        if (expr === 'happy' || expr === 'excited') pixel(x, y + 3, 'pink');
      } else if (expr === 'surprised') {
        ellipse(x, y, 2, 4, 'pink');
      } else if (expr === 'sleepy' || expr === 'thoughtful') {
        line(x - 3, y, x + 3, y, 'pink');
      } else if (expr === 'sad' || expr === 'angry') {
        line(x - 3, y + 2, x, y, 'pink');
        line(x, y, x + 3, y + 2, 'pink');
      } else if (expr === 'shy') {
        line(x - 3, y, x - 1, y + 1, 'pink');
        line(x - 1, y + 1, x + 1, y, 'pink');
        line(x + 1, y, x + 3, y + 1, 'pink');
      } else {
        line(x - 3, y, x, y + 1, 'pink');
        line(x, y + 1, x + 3, y, 'pink');
      }
    };

    const renderFrame = () => {
      const expr = expressionRef.current;
      const state = interactionRef.current;

      createGrid();

      const closed = blink > 0;
      const eyeY = expr === 'sleepy' ? 25 : 23;

      if (expr !== 'sleepy') {
        if (expr === 'curious') {
          line(17, 12, 22, 10, 'pink');
          line(42, 12, 47, 12, 'pink');
        } else if (expr === 'angry') {
          line(17, 11, 23, 14, 'pink');
          line(41, 14, 47, 11, 'pink');
        } else if (expr === 'sad' || expr === 'shy') {
          line(17, 13, 22, 11, 'pink');
          line(42, 11, 47, 13, 'pink');
        } else if (expr === 'thoughtful') {
          line(17, 12, 22, 12, 'pink');
          line(42, 11, 47, 10, 'pink');
        } else {
          line(17, 12, 22, 12, 'pink');
          line(42, 12, 47, 12, 'pink');
        }
      }

      const lookX =
        state === 'thinking'
          ? Math.sin(frame * 0.06) * 1.8
          : eyeOffsetRef.current.x;
      const lookY = state === 'thinking' ? -1.4 : eyeOffsetRef.current.y;

      drawEye(20, eyeY, lookX, lookY, closed, expr);
      drawEye(44, eyeY, lookX, lookY, closed, expr);

      const blushWidth =
        expr === 'shy' || expr === 'affectionate' ? 6 : 4;
      for (let i = 0; i < blushWidth; i += 1) {
        pixel(11 + i, 30, 'pink');
        pixel(53 - blushWidth + i, 30, 'pink');
      }

      if (!closed) {
        drawMouth(expr, state, frame);
      }

      if (
        expr === 'happy' ||
        expr === 'smiling' ||
        expr === 'excited' ||
        expr === 'affectionate'
      ) {
        pixel(8, 17, 'blue');
        pixel(55, 17, 'blue');
        pixel(10, 19, 'blue');
        pixel(53, 19, 'blue');
        if (expr === 'excited' || expr === 'affectionate') {
          pixel(6, 15, 'pink');
          pixel(57, 15, 'pink');
          pixel(12, 13, 'white');
          pixel(51, 13, 'white');
        }
      }

      if (expr === 'surprised') {
        pixel(15, 9, 'pink');
        pixel(48, 9, 'pink');
      }

      if (state === 'thinking') {
        const dotIdx = Math.floor(frame / 18) % 3;
        pixel(54 + dotIdx * 3, 10, 'blue');
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#090c16';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      for (let y = 0; y < GRID_H; y += 1) {
        for (let x = 0; x < GRID_W; x += 1) {
          const px = x * CELL_SIZE + CELL_SIZE / 2;
          const py = y * CELL_SIZE + CELL_SIZE / 2;
          ctx.beginPath();
          ctx.arc(px, py, 2, 0, Math.PI * 2);
          ctx.fillStyle = MATRIX_COLORS.off;
          ctx.fill();
        }
      }

      for (let y = 0; y < GRID_H; y += 1) {
        for (let x = 0; x < GRID_W; x += 1) {
          const color = grid[y][x];
          if (!color) continue;
          const px = x * CELL_SIZE + CELL_SIZE / 2;
          const py = y * CELL_SIZE + CELL_SIZE / 2;
          ctx.shadowBlur = 9;
          ctx.shadowColor = color;
          ctx.beginPath();
          ctx.arc(px, py, 3.5, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
    };

    const tick = () => {
      if (document.visibilityState === 'hidden') {
        rafId = 0;
        return;
      }

      frame += 1;

      const max = 2;
      eyeOffsetRef.current.x +=
        (pointerRef.current.x * max - eyeOffsetRef.current.x) * 0.12;
      eyeOffsetRef.current.y +=
        (pointerRef.current.y * max - eyeOffsetRef.current.y) * 0.12;

      if (motionRef.current && !prefersReducedMotion) {
        if (frame >= nextBlink && blink === 0) {
          blink = 1;
          nextBlink = frame + 180 + Math.random() * 220;
        }
        if (blink > 0) {
          blink += 1;
          if (blink > 8) blink = 0;
        }
      } else {
        blink = 0;
      }

      renderFrame();
      rafId = window.requestAnimationFrame(tick);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && rafId === 0) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, []);

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    pointerRef.current = {
      x: Math.max(
        -1,
        Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2)
      ),
      y: Math.max(
        -1,
        Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2)
      ),
    };
  };

  const handlePointerLeave = () => {
    pointerRef.current = { x: 0, y: 0 };
  };

  return (
    <div className="w-full max-w-[520px] rounded-[24px] border border-[#8064a7]/65 bg-gradient-to-br from-[#302a42] to-[#15131f] p-3.5 sm:p-4 shadow-[0_24px_70px_rgba(0,0,0,0.65),0_0_32px_rgba(167,123,255,0.16)]">
      <div className="overflow-hidden rounded-[14px] border-2 border-[#44345f] bg-[#090c16] shadow-[inset_0_0_30px_rgba(0,0,0,0.9)]">
        <canvas
          ref={canvasRef}
          width={640}
          height={480}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          aria-label="Visor interativo LED Matrix da Mina"
          className="block h-auto w-full cursor-crosshair [image-rendering:pixelated]"
        />
      </div>
    </div>
  );
}
