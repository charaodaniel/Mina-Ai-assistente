import type { Animator } from './Animator';
import type { AssetManager, BodyPartSlot } from './AssetManager';
import type { Head25DState, RigBinding } from './Rigging';
import type { WorldBoneTransform } from './Skeleton';

export interface JointHitResult {
  boneId: string;
  handleType: 'end' | 'start';
  distance: number;
}

export class Renderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private showSkeleton = true;
  private transparentStage = false;
  private selectedBoneId: string | null = 'head';
  private lastWorldTransforms: Record<string, WorldBoneTransform> = {};

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Contexto Canvas 2D indisponível neste navegador.');
    }
    this.ctx = context;
  }

  setShowSkeleton(show: boolean): void {
    this.showSkeleton = show;
  }

  setTransparentStage(enabled: boolean): void {
    this.transparentStage = enabled;
  }

  setSelectedBoneId(boneId: string | null): void {
    this.selectedBoneId = boneId;
  }

  getLastWorldTransforms(): Record<string, WorldBoneTransform> {
    return this.lastWorldTransforms;
  }

  /**
   * Detecta qual junta ou ponta de osso foi clicada no canvas (em coordenadas CSS relativas ao canvas).
   */
  hitTestJoint(cssX: number, cssY: number, maxRadius = 18): JointHitResult | null {
    let best: JointHitResult | null = null;

    for (const bone of Object.values(this.lastWorldTransforms)) {
      const dEnd = Math.hypot(cssX - bone.endX, cssY - bone.endY);
      if (dEnd <= maxRadius && (!best || dEnd < best.distance)) {
        best = { boneId: bone.id, handleType: 'end', distance: dEnd };
      }
      const dStart = Math.hypot(cssX - bone.startX, cssY - bone.startY);
      if (dStart <= maxRadius * 0.85 && (!best || dStart < best.distance)) {
        best = { boneId: bone.id, handleType: 'start', distance: dStart };
      }
    }

    return best;
  }

  /**
   * Calcula o novo ângulo local para um osso de modo que aponte para a posição do cursor.
   */
  solveBoneAngleFromCursor(
    animator: Animator,
    boneId: string,
    cursorCssX: number,
    cursorCssY: number
  ): number | null {
    const boneDef = animator.skeleton.getBone(boneId);
    const worldBone = this.lastWorldTransforms[boneId];
    if (!boneDef || !worldBone) return null;

    const dx = cursorCssX - worldBone.startX;
    const dy = cursorCssY - worldBone.startY;
    if (Math.hypot(dx, dy) < 4) return null;

    const targetWorldAngle = Math.atan2(dy, dx);
    const parentRot = boneDef.parentId
      ? this.lastWorldTransforms[boneDef.parentId]?.accumulatedRotation ?? 0
      : 0;

    let delta = targetWorldAngle - boneDef.baseDir - parentRot;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    return delta;
  }

  render(animator: Animator, assets: AssetManager): WorldBoneTransform | undefined {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(300, rect.width || this.canvas.clientWidth || 560);
    const height = Math.max(260, rect.height || this.canvas.clientHeight || 460);
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    if (
      this.canvas.width !== Math.round(width * dpr) ||
      this.canvas.height !== Math.round(height * dpr)
    ) {
      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
    }

    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const snapshot = animator.getSnapshot();
    const scale = this.transparentStage
      ? Math.min(1.58, Math.max(0.70, Math.min((height / 375) * 0.94, width / 235)))
      : Math.min(1.12, Math.max(0.70, Math.min((height / 460) * 0.94, width / 280)));
    const floorY = this.transparentStage ? height * 0.95 : height * 0.87;
    const centerX = width * 0.5 + snapshot.rootOffsetX * scale;

    // 1. Calcula transforms iniciais para ancorar os pés ao chão sem flutuação nem efeito dependurado
    const baseRootY = floorY - 142 * scale;
    const probeTransforms = animator.skeleton.computeWorldTransforms(centerX, baseRootY, scale);

    const bindingL = animator.rigging.getBinding('footL');
    const bindingR = animator.rigging.getBinding('footR');
    const footLeft = probeTransforms['footL'];
    const footRight = probeTransforms['footR'];

    const soleL = footLeft
      ? footLeft.startY + (bindingL ? bindingL.height * (1.0 - bindingL.pivotY) : footLeft.length) * scale
      : baseRootY + 140 * scale;
    const soleR = footRight
      ? footRight.startY + (bindingR ? bindingR.height * (1.0 - bindingR.pivotY) : footRight.length) * scale
      : baseRootY + 140 * scale;
    let lowestSoleY = Math.max(soleL, soleR);

    // Se o vestido ou quadril for longo (como no vestido de gala ou festa), ancora com base no comprimento do vestido
    const bindingHips = animator.rigging.getBinding('hips');
    if (bindingHips && bindingHips.visible) {
      const hipsBone = probeTransforms['hips'];
      if (hipsBone) {
        const hipsSole = hipsBone.startY + bindingHips.height * (1.0 - bindingHips.pivotY) * scale;
        if (hipsSole > lowestSoleY) {
          lowestSoleY = hipsSole;
        }
      }
    }

    // Corrige altura vertical para que a sola do pé toque com precisão o piso e a sombra de contato,
    // permitindo deslocamento vertical de corpo inteiro apenas para ações deliberadas (como sentar ou pular)
    const groundDelta = floorY - lowestSoleY;
    const isDeliberateVerticalShift = Math.abs(snapshot.rootOffsetY) > 8;
    const groundedRootY =
      baseRootY + groundDelta + (isDeliberateVerticalShift ? snapshot.rootOffsetY * scale : 0);

    const worldTransforms = animator.skeleton.computeWorldTransforms(
      centerX,
      groundedRootY,
      scale
    );
    this.lastWorldTransforms = worldTransforms;

    // 2. Cenário limpo de palco 2.5D com sombras de contato nítidas sob cada pé da Mina
    this.drawStageEnvironment(
      ctx,
      width,
      height,
      floorY,
      centerX,
      scale,
      snapshot.rootOffsetY,
      worldTransforms['footL'],
      worldTransforms['footR']
    );

    // 3. Ordena camadas dinamicamente considerando profundidade 2.5D do giro de cabeça (yaw)
    const bindings = animator.rigging.getAllBindings().map((binding) => {
      let dynamicZ = binding.zIndex;
      const yaw = snapshot.headState.yaw;
      if (binding.slot === 'hairStrandL') {
        dynamicZ = yaw > 0.14 ? 18 : 24;
      } else if (binding.slot === 'hairStrandR') {
        dynamicZ = yaw < -0.14 ? 18 : 24;
      } else if (binding.slot === 'upperArmL' || binding.slot === 'forearmL' || binding.slot === 'handL') {
        dynamicZ = yaw > 0.48 ? 10 : binding.zIndex;
      } else if (binding.slot === 'upperArmR' || binding.slot === 'forearmR' || binding.slot === 'handR') {
        dynamicZ = yaw < -0.48 ? 10 : binding.zIndex;
      }
      return { binding, dynamicZ };
    });

    bindings.sort((a, b) => a.dynamicZ - b.dynamicZ);

    const hasSeparateEyes = assets.getImage('eyes') !== null;

    // 4. Desenha cada parte da personagem
    for (const { binding } of bindings) {
      if (!binding.visible) continue;
      const bone = worldTransforms[binding.boneId];
      if (!bone) continue;

      const customImg = assets.getImage(binding.slot);
      if (customImg) {
        this.drawCustomPartImage(
          ctx,
          customImg,
          binding,
          bone,
          scale,
          snapshot.headState,
          snapshot.hairAngles,
          snapshot.breathAmount,
          hasSeparateEyes
        );
      } else if (!binding.slot.startsWith('base')) {
        this.drawStyledMinaPart(
          ctx,
          binding.slot,
          binding,
          bone,
          worldTransforms,
          scale,
          snapshot.headState,
          snapshot.hairAngles
        );
      }
    }

    // 5. Sobreposição opcional do esqueleto virtual e alças de articulação
    if (this.showSkeleton) {
      this.drawSkeletonOverlay(ctx, worldTransforms);
    }

    return worldTransforms['head'];
  }

  private drawStageEnvironment(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    floorY: number,
    centerX: number,
    scale: number,
    rootOffsetY: number,
    footL?: WorldBoneTransform,
    footR?: WorldBoneTransform
  ): void {
    if (!this.transparentStage) {
      const bgGrad = ctx.createRadialGradient(
        centerX,
        height * 0.42,
        20,
        centerX,
        height * 0.5,
        Math.max(width, height) * 0.72
      );
      bgGrad.addColorStop(0, '#231647');
      bgGrad.addColorStop(0.55, '#150D2C');
      bgGrad.addColorStop(1, '#0C071B');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Perspectiva sutil de piso 2.5D
      const floorGrad = ctx.createLinearGradient(0, floorY - 12, 0, height);
      floorGrad.addColorStop(0, 'rgba(139, 92, 246, 0.16)');
      floorGrad.addColorStop(1, 'rgba(10, 6, 22, 0.92)');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, floorY - 4, width, height - floorY + 4);

      // Linha do horizonte/chão
      ctx.strokeStyle = 'rgba(196, 167, 255, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, floorY);
      ctx.lineTo(width, floorY);
      ctx.stroke();

      // Grade de referência discreta no chão
      ctx.strokeStyle = 'rgba(196, 167, 255, 0.08)';
      for (let i = -5; i <= 5; i++) {
        ctx.beginPath();
        ctx.moveTo(centerX + i * 32, floorY);
        ctx.lineTo(centerX + i * 68, height);
        ctx.stroke();
      }
    }

    // Sombra de contato realista da Mina no chão
    const shadowScale = Math.max(0.75, 1 - Math.abs(rootOffsetY) * 0.004);

    // 1. Sombra ambiente central suave sob o corpo/vestido
    const shadowGrad = ctx.createRadialGradient(
      centerX,
      floorY + 2,
      4,
      centerX,
      floorY + 2,
      64 * scale * shadowScale
    );
    shadowGrad.addColorStop(0, 'rgba(5, 2, 14, 0.58)');
    shadowGrad.addColorStop(0.55, 'rgba(15, 8, 34, 0.28)');
    shadowGrad.addColorStop(1, 'rgba(15, 8, 34, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.ellipse(centerX, floorY + 2, 64 * scale * shadowScale, 13 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Pontos nítidos de apoio no solo sob cada sapato
    if (footL) {
      const footLGrad = ctx.createRadialGradient(
        footL.startX,
        floorY + 1,
        1,
        footL.startX,
        floorY + 1,
        22 * scale * shadowScale
      );
      footLGrad.addColorStop(0, 'rgba(3, 1, 8, 0.65)');
      footLGrad.addColorStop(0.6, 'rgba(10, 4, 20, 0.24)');
      footLGrad.addColorStop(1, 'rgba(10, 4, 20, 0)');
      ctx.fillStyle = footLGrad;
      ctx.beginPath();
      ctx.ellipse(footL.startX, floorY + 1, 22 * scale * shadowScale, 6.5 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (footR) {
      const footRGrad = ctx.createRadialGradient(
        footR.startX,
        floorY + 1,
        1,
        footR.startX,
        floorY + 1,
        22 * scale * shadowScale
      );
      footRGrad.addColorStop(0, 'rgba(3, 1, 8, 0.65)');
      footRGrad.addColorStop(0.6, 'rgba(10, 4, 20, 0.24)');
      footRGrad.addColorStop(1, 'rgba(10, 4, 20, 0)');
      ctx.fillStyle = footRGrad;
      ctx.beginPath();
      ctx.ellipse(footR.startX, floorY + 1, 22 * scale * shadowScale, 6.5 * scale, 0, 0, Math.PI * 2);
    }
  }

  private drawCustomPartImage(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    binding: RigBinding,
    bone: WorldBoneTransform,
    scale: number,
    headState: Head25DState,
    hairAngles: Record<'hairBack' | 'strandL' | 'strandR' | 'bangs', number>,
    breathAmount: number,
    hasSeparateEyes: boolean
  ): void {
    ctx.save();

    let parallaxX = 0;
    let parallaxY = 0;
    let extraRot = 0;

    if (binding.slot === 'face') {
      parallaxX = headState.yaw * 14 * scale;
      parallaxY = headState.pitch * 9 * scale;
    } else if (binding.slot === 'eyes') {
      parallaxX = (headState.yaw * 11 + headState.eyeLookX * 2.2) * scale;
      parallaxY = (headState.pitch * 6.5 + headState.eyeLookY * 1.4) * scale;
    } else if (binding.slot === 'mouth') {
      parallaxX = headState.yaw * 10.5 * scale;
      parallaxY = headState.pitch * 5.8 * scale;
    } else if (binding.slot === 'hairBack') {
      parallaxX = -headState.yaw * 10 * scale;
      extraRot = hairAngles.hairBack * 0.96;
    } else if (binding.slot === 'hairFront') {
      parallaxX = headState.yaw * 7.5 * scale;
      parallaxY = headState.pitch * 3 * scale;
      extraRot = hairAngles.bangs * 0.65;
    } else if (binding.slot === 'hairStrandL') {
      parallaxX = headState.yaw * 5 * scale;
      extraRot = hairAngles.strandL * 1.12;
    } else if (binding.slot === 'hairStrandR') {
      parallaxX = headState.yaw * 5 * scale;
      extraRot = hairAngles.strandR * 1.12;
    } else if (binding.slot === 'head') {
      parallaxX = headState.yaw * 4 * scale;
      parallaxY = headState.pitch * 3 * scale;
    } else if (binding.slot === 'chest') {
      // Respiração natural: o tórax/peito sobe e expande suavemente acompanhando o movimento do tronco
      parallaxY = -breathAmount * 1.9 * scale;
    }

    ctx.translate(bone.startX + parallaxX, bone.startY + parallaxY);
    ctx.rotate(bone.accumulatedRotation);
    ctx.translate(binding.offsetX * scale, binding.offsetY * scale);
    ctx.rotate((binding.baseRotation ?? 0) + extraRot);

    const drawW = binding.width * binding.scale * scale;
    const drawH = binding.height * binding.scale * scale;
    const ox = -drawW * binding.pivotX;
    const oy = -drawH * binding.pivotY;

    if (binding.slot === 'head' || binding.slot === 'hairFront') {
      const turnCompress = 1 - Math.abs(headState.yaw) * 0.08;
      ctx.scale(turnCompress, 1);
    } else if (binding.slot === 'chest') {
      const breathScaleX = 1 + breathAmount * 0.015;
      const breathScaleY = 1 + breathAmount * 0.022;
      ctx.scale(breathScaleX, breathScaleY);
    } else if (binding.slot === 'eyes') {
      const turnCompress = 1 - Math.abs(headState.yaw) * 0.14;
      const blinkVal =
        headState.expression === 'sleepy' ? Math.max(0.68, headState.blink) : headState.blink;
      const eyeOpenScale = Math.max(0.06, 1 - blinkVal * 0.94);

      ctx.scale(turnCompress, eyeOpenScale);
      if (blinkVal <= 0.72) {
        ctx.drawImage(img, ox, oy, drawW, drawH);
      }

      if (blinkVal > 0.45) {
        // Restaura escala vertical para desenhar cílios suaves na piscada
        ctx.scale(1, 1 / eyeOpenScale);
        ctx.strokeStyle = '#4D3244';
        ctx.lineWidth = Math.max(1.15, 1.35 * scale);
        ctx.lineCap = 'round';
        const leftX = ox + drawW * 0.23;
        const rightX = ox + drawW * 0.77;
        const lidW = drawW * 0.17;
        const curveDip = (headState.expression === 'happy' ? -1.8 : 1.5) * scale * blinkVal;
        for (const ex of [leftX, rightX]) {
          ctx.beginPath();
          ctx.moveTo(ex - lidW, 0);
          ctx.quadraticCurveTo(ex, curveDip, ex + lidW, 0);
          ctx.stroke();
        }
      }
      ctx.restore();
      return;
    } else if (binding.slot === 'mouth') {
      const turnCompress = 1 - Math.abs(headState.yaw) * 0.12;
      const rawOpen =
        headState.expression === 'surprised'
          ? Math.max(0.42, headState.mouthOpen)
          : headState.mouthOpen;
      const open = Math.min(0.75, rawOpen);
      ctx.scale(turnCompress, 1);
      if (open > 0.14) {
        const mouthW = drawW * (0.2 + open * 0.08);
        const mouthH = Math.max(0.7 * scale, drawH * (0.14 + open * 0.24));

        // Boca anime delicada em rosa suave, sem borda escura assustadora
        ctx.fillStyle = '#E06D8D';
        ctx.beginPath();
        ctx.ellipse(0, 0.35 * scale, mouthW, mouthH, 0, 0, Math.PI * 2);
        ctx.fill();

        // Língua suave clara na base
        ctx.fillStyle = '#FFB7C8';
        ctx.beginPath();
        ctx.ellipse(0, 0.35 * scale + mouthH * 0.32, mouthW * 0.65, mouthH * 0.46, 0, 0, Math.PI);
        ctx.fill();

        // Traço superior delicado
        ctx.strokeStyle = '#964E63';
        ctx.lineWidth = Math.max(0.55, 0.65 * scale);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-mouthW * 0.95, 0.2 * scale);
        ctx.quadraticCurveTo(0, 0.35 * scale - mouthH * 0.95, mouthW * 0.95, 0.2 * scale);
        ctx.stroke();
      } else {
        ctx.drawImage(img, ox, oy, drawW, drawH);
      }
      ctx.restore();
      return;
    }

    ctx.drawImage(img, ox, oy, drawW, drawH);

    // Pálpebras e micro-expressão orgânica quando não há camada separada de olhos
    if (binding.slot === 'head') {
      if (!hasSeparateEyes) {
        const blinkVal =
          headState.expression === 'sleepy' ? Math.max(0.68, headState.blink) : headState.blink;

        if (blinkVal > 0.08) {
          const leftEyeX = ox + drawW * 0.314 + headState.yaw * 2 * scale;
          const rightEyeX = ox + drawW * 0.686 + headState.yaw * 2 * scale;
          const eyeY = oy + drawH * 0.64;
          const lidW = drawW * 0.115;
          const lidH = drawH * 0.055 * blinkVal;

          ctx.fillStyle = '#FCE1DB';
          ctx.strokeStyle = '#3B2335';
          ctx.lineWidth = Math.max(1.2, 1.5 * scale);

          for (const ex of [leftEyeX, rightEyeX]) {
            ctx.beginPath();
            ctx.ellipse(ex, eyeY - lidH * 0.15, lidW, Math.max(1.2, lidH), 0, 0, Math.PI * 2);
            ctx.fill();

            if (blinkVal > 0.45) {
              ctx.beginPath();
              ctx.moveTo(ex - lidW * 0.9, eyeY);
              ctx.quadraticCurveTo(ex, eyeY + lidH * 0.55, ex + lidW * 0.9, eyeY);
              ctx.stroke();
            }
          }
        }
      }

      if (headState.expression === 'shy' || headState.expression === 'affectionate') {
        ctx.fillStyle = 'rgba(245, 130, 175, 0.28)';
        const blushY = oy + drawH * 0.72;
        ctx.beginPath();
        ctx.ellipse(ox + drawW * 0.27, blushY, drawW * 0.075, drawH * 0.028, 0, 0, Math.PI * 2);
        ctx.ellipse(ox + drawW * 0.73, blushY, drawW * 0.075, drawH * 0.028, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawStyledMinaPart(
    ctx: CanvasRenderingContext2D,
    slot: BodyPartSlot,
    binding: RigBinding,
    bone: WorldBoneTransform,
    worldTransforms: Record<string, WorldBoneTransform>,
    scale: number,
    headState: Head25DState,
    hairAngles: Record<'hairBack' | 'strandL' | 'strandR' | 'bangs', number>
  ): void {
    if (slot === 'hips' && worldTransforms['spine']) {
      const spineBone = worldTransforms['spine'];
      ctx.save();
      ctx.translate(spineBone.startX, spineBone.startY);
      ctx.rotate(spineBone.accumulatedRotation);
      this.renderSpineWaist(ctx, spineBone.length, scale, headState.yaw);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(bone.startX, bone.startY);

    switch (slot) {
      case 'hairBack':
        ctx.rotate(bone.accumulatedRotation * 0.45 + hairAngles.hairBack);
        this.renderHairBack(ctx, scale, headState);
        break;
      case 'thighL':
      case 'thighR':
        ctx.rotate(bone.worldAngle - Math.PI / 2);
        this.renderThigh(ctx, bone.length, scale);
        break;
      case 'shinL':
      case 'shinR':
        ctx.rotate(bone.worldAngle - Math.PI / 2);
        this.renderShin(ctx, bone.length, scale);
        break;
      case 'footL':
      case 'footR':
        ctx.rotate(bone.worldAngle - Math.PI / 2);
        this.renderShoe(ctx, scale, slot === 'footL' ? -1 : 1);
        break;
      case 'upperArmL':
      case 'upperArmR':
        ctx.rotate(bone.worldAngle - Math.PI / 2);
        this.renderUpperArm(ctx, bone.length, scale);
        break;
      case 'forearmL':
      case 'forearmR':
        ctx.rotate(bone.worldAngle - Math.PI / 2);
        this.renderForearm(ctx, bone.length, scale);
        break;
      case 'handL':
      case 'handR':
        ctx.rotate(bone.worldAngle - Math.PI / 2);
        this.renderHand(ctx, scale, slot === 'handL' ? -1 : 1);
        break;
      case 'hips':
        ctx.rotate(bone.accumulatedRotation);
        this.renderHipsSkirt(ctx, bone.length, scale, headState.yaw);
        break;
      case 'torso':
        ctx.rotate(bone.accumulatedRotation);
        this.renderTorso(ctx, bone.length, scale, headState.yaw);
        break;
      case 'neck':
        ctx.rotate(bone.accumulatedRotation);
        this.renderNeck(ctx, bone.length, scale);
        break;
      case 'head':
        ctx.rotate(bone.accumulatedRotation);
        this.renderHead25D(ctx, scale, headState);
        break;
      case 'face':
        ctx.rotate(bone.accumulatedRotation);
        this.renderFace25D(ctx, scale, headState);
        break;
      case 'hairStrandL':
        ctx.translate((-31 + headState.yaw * 10) * scale, -44 * scale);
        ctx.rotate(bone.accumulatedRotation * 0.35 + hairAngles.strandL);
        this.renderHairStrand(ctx, scale, -1, headState.yaw);
        break;
      case 'hairStrandR':
        ctx.translate((31 + headState.yaw * 10) * scale, -44 * scale);
        ctx.rotate(bone.accumulatedRotation * 0.35 + hairAngles.strandR);
        this.renderHairStrand(ctx, scale, 1, headState.yaw);
        break;
      case 'hairFront':
        ctx.rotate(bone.accumulatedRotation);
        this.renderHairFront25D(ctx, scale, headState, hairAngles.bangs);
        break;
      default:
        void binding;
        break;
    }

    ctx.restore();
  }

  private renderHairBack(
    ctx: CanvasRenderingContext2D,
    scale: number,
    headState: Head25DState
  ): void {
    const px = -headState.yaw * 15 * scale;
    const py = -headState.pitch * 6 * scale;
    ctx.translate(px, py - 52 * scale);

    const grad = ctx.createLinearGradient(0, -10 * scale, 0, 145 * scale);
    grad.addColorStop(0, '#44266E');
    grad.addColorStop(0.55, '#5D3A92');
    grad.addColorStop(1, '#7952B5');

    ctx.fillStyle = grad;
    ctx.strokeStyle = '#2B1648';
    ctx.lineWidth = 1.6 * scale;

    ctx.beginPath();
    ctx.moveTo(-42 * scale, 10 * scale);
    ctx.bezierCurveTo(-56 * scale, 52 * scale, -58 * scale, 106 * scale, -40 * scale, 138 * scale);
    ctx.lineTo(-22 * scale, 126 * scale);
    ctx.lineTo(-8 * scale, 144 * scale);
    ctx.lineTo(8 * scale, 132 * scale);
    ctx.lineTo(24 * scale, 142 * scale);
    ctx.lineTo(42 * scale, 136 * scale);
    ctx.bezierCurveTo(58 * scale, 104 * scale, 56 * scale, 52 * scale, 42 * scale, 10 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Brilho volumétrico suave no cabelo traseiro
    ctx.fillStyle = 'rgba(233, 213, 255, 0.16)';
    ctx.beginPath();
    ctx.ellipse(headState.yaw * -10 * scale, 62 * scale, 26 * scale, 36 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private renderThigh(ctx: CanvasRenderingContext2D, len: number, scale: number): void {
    const wTop = 12.5 * scale;
    const wBot = 9.5 * scale;

    ctx.fillStyle = '#FCDCD8';
    ctx.strokeStyle = '#8B5A78';
    ctx.lineWidth = 1.3 * scale;

    ctx.beginPath();
    ctx.moveTo(-wTop, -4 * scale);
    ctx.quadraticCurveTo(-wTop - 1.5 * scale, len * 0.5, -wBot, len + 4 * scale);
    ctx.arc(0, len + 4 * scale, wBot, Math.PI, 0, true);
    ctx.quadraticCurveTo(wTop + 1.5 * scale, len * 0.5, wTop, -4 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sombra lateral volumétrica
    ctx.fillStyle = 'rgba(218, 152, 168, 0.25)';
    ctx.beginPath();
    ctx.ellipse(wTop * 0.38, len * 0.5, 4 * scale, len * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private renderShin(ctx: CanvasRenderingContext2D, len: number, scale: number): void {
    const wTop = 9.5 * scale;
    const wBot = 6.5 * scale;

    // Joelho suave acima do início para sobreposição contínua na articulação
    ctx.fillStyle = '#FCDCD8';
    ctx.beginPath();
    ctx.arc(0, 0, wTop * 0.94, 0, Math.PI * 2);
    ctx.fill();

    // Meia 7/8 roxo-lavanda escura
    const sockGrad = ctx.createLinearGradient(-wTop, 0, wTop, 0);
    sockGrad.addColorStop(0, '#36225B');
    sockGrad.addColorStop(0.5, '#4E3480');
    sockGrad.addColorStop(1, '#2B1A49');

    ctx.fillStyle = sockGrad;
    ctx.strokeStyle = '#1E1136';
    ctx.lineWidth = 1.3 * scale;

    ctx.beginPath();
    ctx.moveTo(-wTop, 5 * scale);
    ctx.quadraticCurveTo(-wTop - 1 * scale, len * 0.35, -wBot, len);
    ctx.lineTo(wBot, len);
    ctx.quadraticCurveTo(wTop + 1 * scale, len * 0.35, wTop, 5 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Detalhe de renda rosa no topo da meia
    ctx.fillStyle = '#F5A8D5';
    ctx.fillRect(-wTop, 4 * scale, wTop * 2, 3.2 * scale);
  }

  private renderShoe(ctx: CanvasRenderingContext2D, scale: number, side: -1 | 1): void {
    ctx.fillStyle = '#24153E';
    ctx.strokeStyle = '#140B26';
    ctx.lineWidth = 1.3 * scale;

    ctx.beginPath();
    ctx.ellipse(side * 3.5 * scale, 10 * scale, 12.5 * scale, 7.2 * scale, side * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tira e fivela delicada
    ctx.strokeStyle = '#F5A8D5';
    ctx.lineWidth = 1.8 * scale;
    ctx.beginPath();
    ctx.moveTo(-5 * scale, 6 * scale);
    ctx.lineTo(7 * scale, 6 * scale);
    ctx.stroke();
  }

  private renderUpperArm(ctx: CanvasRenderingContext2D, len: number, scale: number): void {
    const w = 7.4 * scale;
    // Ombro arredondado da manga lavanda
    ctx.fillStyle = '#EADFFF';
    ctx.strokeStyle = '#7353A3';
    ctx.lineWidth = 1.3 * scale;

    ctx.beginPath();
    ctx.arc(0, 2 * scale, w * 1.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Braço
    ctx.fillStyle = '#FDE3DF';
    ctx.strokeStyle = '#8F5E76';
    ctx.beginPath();
    ctx.roundRect(-w, 2 * scale, w * 2, len + 2 * scale, w);
    ctx.fill();
    ctx.stroke();

    // Manga curta bufante cobrindo o terço superior
    ctx.fillStyle = '#E5D3FF';
    ctx.strokeStyle = '#6D4C9E';
    ctx.beginPath();
    ctx.roundRect(-w * 1.22, -4 * scale, w * 2.44, len * 0.45, 7 * scale);
    ctx.fill();
    ctx.stroke();
  }

  private renderForearm(ctx: CanvasRenderingContext2D, len: number, scale: number): void {
    const wTop = 6.6 * scale;
    const wBot = 5.0 * scale;

    // Articulação suave do cotovelo
    ctx.fillStyle = '#FDE3DF';
    ctx.beginPath();
    ctx.arc(0, 0, wTop * 0.95, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FDE3DF';
    ctx.strokeStyle = '#8F5E76';
    ctx.lineWidth = 1.3 * scale;

    ctx.beginPath();
    ctx.moveTo(-wTop, 0);
    ctx.lineTo(-wBot, len);
    ctx.arc(0, len, wBot, Math.PI, 0, true);
    ctx.lineTo(wTop, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pulseira delicada lilás
    ctx.fillStyle = '#C4A7FF';
    ctx.fillRect(-wBot - 0.5 * scale, len - 6 * scale, (wBot + 0.5 * scale) * 2, 3 * scale);
  }

  private renderHand(ctx: CanvasRenderingContext2D, scale: number, side: -1 | 1): void {
    ctx.fillStyle = '#FDE3DF';
    ctx.strokeStyle = '#8F5E76';
    ctx.lineWidth = 1.2 * scale;

    ctx.beginPath();
    ctx.ellipse(side * 1 * scale, 8 * scale, 6.2 * scale, 8.2 * scale, side * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Polegar delicado
    ctx.beginPath();
    ctx.ellipse(-side * 4.8 * scale, 5 * scale, 2.5 * scale, 4.2 * scale, -side * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  private renderHipsSkirt(
    ctx: CanvasRenderingContext2D,
    len: number,
    scale: number,
    yaw: number
  ): void {
    const shiftX = yaw * 4 * scale;
    const skirtGrad = ctx.createLinearGradient(0, -len - 6 * scale, 0, 28 * scale);
    skirtGrad.addColorStop(0, '#5A3B8F');
    skirtGrad.addColorStop(0.7, '#432872');
    skirtGrad.addColorStop(1, '#2E1954');

    ctx.fillStyle = skirtGrad;
    ctx.strokeStyle = '#1D0F38';
    ctx.lineWidth = 1.4 * scale;

    ctx.beginPath();
    ctx.moveTo(-21 * scale, -len);
    ctx.quadraticCurveTo(-36 * scale + shiftX, 2 * scale, -39 * scale + shiftX, 24 * scale);
    ctx.quadraticCurveTo(0, 32 * scale, 39 * scale + shiftX, 24 * scale);
    ctx.quadraticCurveTo(36 * scale + shiftX, 2 * scale, 21 * scale, -len);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pregas da saia com profundidade
    ctx.strokeStyle = 'rgba(245, 168, 213, 0.32)';
    ctx.lineWidth = 1.2 * scale;
    for (const f of [-0.6, -0.22, 0.22, 0.6]) {
      ctx.beginPath();
      ctx.moveTo(f * 20 * scale, -len + 4 * scale);
      ctx.lineTo(f * 36 * scale + shiftX, 24 * scale);
      ctx.stroke();
    }

    // Faixa/cintura com laço
    ctx.fillStyle = '#F5A8D5';
    ctx.fillRect(-21.5 * scale, -len - 2 * scale, 43 * scale, 5.5 * scale);
  }

  private renderSpineWaist(
    ctx: CanvasRenderingContext2D,
    len: number,
    scale: number,
    yaw: number
  ): void {
    const shiftX = yaw * 2 * scale;
    const waistGrad = ctx.createLinearGradient(-19 * scale, -len, 19 * scale, 6 * scale);
    waistGrad.addColorStop(0, '#EFE4FF');
    waistGrad.addColorStop(0.55, '#DFCCFF');
    waistGrad.addColorStop(1, '#C5A7F8');

    ctx.fillStyle = waistGrad;
    ctx.strokeStyle = '#6A4B9B';
    ctx.lineWidth = 1.3 * scale;

    ctx.beginPath();
    ctx.moveTo(-17 * scale, 6 * scale);
    ctx.quadraticCurveTo(-19 * scale + shiftX * 0.4, -len * 0.5, -18.5 * scale + shiftX * 0.6, -len - 4 * scale);
    ctx.lineTo(18.5 * scale + shiftX * 0.6, -len - 4 * scale);
    ctx.quadraticCurveTo(19 * scale + shiftX * 0.4, -len * 0.5, 17 * scale, 6 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  private renderTorso(
    ctx: CanvasRenderingContext2D,
    len: number,
    scale: number,
    yaw: number
  ): void {
    const shiftX = yaw * 3 * scale;
    const torsoGrad = ctx.createLinearGradient(-24 * scale, -len, 24 * scale, 10 * scale);
    torsoGrad.addColorStop(0, '#F5EEFF');
    torsoGrad.addColorStop(0.55, '#E4D2FF');
    torsoGrad.addColorStop(1, '#C9AEFA');

    ctx.fillStyle = torsoGrad;
    ctx.strokeStyle = '#6A4B9B';
    ctx.lineWidth = 1.4 * scale;

    // Suéter / blusa ajustada com sobreposição na cintura
    ctx.beginPath();
    ctx.moveTo(-18 * scale, 10 * scale);
    ctx.quadraticCurveTo(-22 * scale, -len * 0.45, -24 * scale, -len + 4 * scale);
    ctx.quadraticCurveTo(shiftX, -len - 4 * scale, 24 * scale, -len + 4 * scale);
    ctx.quadraticCurveTo(22 * scale, -len * 0.45, 18 * scale, 10 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gola delicada e lacinho rosa
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(-12 * scale + shiftX * 0.5, -len + 2 * scale);
    ctx.lineTo(0 + shiftX * 0.8, -len + 16 * scale);
    ctx.lineTo(12 * scale + shiftX * 0.5, -len + 2 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Laço central
    ctx.fillStyle = '#F58CC4';
    ctx.beginPath();
    ctx.ellipse(-5 * scale + shiftX * 0.8, -len + 16 * scale, 5.5 * scale, 3.2 * scale, -0.3, 0, Math.PI * 2);
    ctx.ellipse(5 * scale + shiftX * 0.8, -len + 16 * scale, 5.5 * scale, 3.2 * scale, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(shiftX * 0.8, -len + 16 * scale, 2.6 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  private renderNeck(ctx: CanvasRenderingContext2D, len: number, scale: number): void {
    const w = 7.2 * scale;
    ctx.fillStyle = '#FAD3CE';
    ctx.strokeStyle = '#8E5C75';
    ctx.lineWidth = 1.2 * scale;

    ctx.beginPath();
    ctx.roundRect(-w, -len - 4 * scale, w * 2, len + 10 * scale, 5 * scale);
    ctx.fill();
    ctx.stroke();

    // Sombra do queixo no pescoço
    ctx.fillStyle = 'rgba(180, 108, 128, 0.32)';
    ctx.beginPath();
    ctx.ellipse(0, -len + 2 * scale, w * 0.95, 5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private renderHead25D(
    ctx: CanvasRenderingContext2D,
    scale: number,
    headState: Head25DState
  ): void {
    const yaw = headState.yaw;
    const pitch = headState.pitch;
    const absYaw = Math.abs(yaw);
    const turnDir = yaw >= 0 ? 1 : -1;

    ctx.save();
    ctx.translate(0, -34 * scale);

    // Orelhas com visibilidade e profundidade 2.5D
    const nearEarScale = 1 + absYaw * 0.25;
    const farEarAlpha = Math.max(0, 1 - absYaw * 1.45);
    const drawEar = (side: -1 | 1, alpha: number, sScale: number) => {
      if (alpha <= 0.05) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      const earX = (side * 33 - yaw * 14) * scale;
      const earY = (5 + pitch * 5) * scale;
      ctx.fillStyle = '#FCD9D4';
      ctx.strokeStyle = '#8F5E76';
      ctx.lineWidth = 1.2 * scale;
      ctx.beginPath();
      ctx.ellipse(earX, earY, 5.5 * scale * sScale, 8.5 * scale, side * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    drawEar(-1, yaw > 0 ? farEarAlpha : 1, yaw < 0 ? nearEarScale : 1);
    drawEar(1, yaw < 0 ? farEarAlpha : 1, yaw > 0 ? nearEarScale : 1);

    // Contorno facial volumétrico 2.5D: o queixo e bochecha acompanham a perspectiva do giro
    const jawX = yaw * 12 * scale;
    const jawY = (31 + pitch * 8) * scale;
    const leftCheekW = (34 - Math.max(0, -yaw) * 7 + Math.max(0, yaw) * 2) * scale;
    const rightCheekW = (34 - Math.max(0, yaw) * 7 + Math.max(0, -yaw) * 2) * scale;

    const skinGrad = ctx.createRadialGradient(
      yaw * 10 * scale,
      -4 * scale,
      6 * scale,
      -yaw * 8 * scale,
      10 * scale,
      44 * scale
    );
    skinGrad.addColorStop(0, '#FFF1EE');
    skinGrad.addColorStop(0.68, '#FDE0DC');
    skinGrad.addColorStop(1, '#F2BEBA');

    ctx.fillStyle = skinGrad;
    ctx.strokeStyle = '#7D4E67';
    ctx.lineWidth = 1.5 * scale;

    ctx.beginPath();
    ctx.moveTo(0, -34 * scale);
    // Lado direito
    ctx.bezierCurveTo(
      rightCheekW * 0.96,
      -34 * scale,
      rightCheekW * 1.04,
      -2 * scale,
      rightCheekW * 0.86 - (turnDir > 0 ? absYaw * 4 * scale : 0),
      14 * scale
    );
    ctx.quadraticCurveTo(jawX + 14 * scale, jawY, jawX, jawY);
    // Lado esquerdo
    ctx.quadraticCurveTo(jawX - 14 * scale, jawY, -leftCheekW * 0.86 + (turnDir < 0 ? absYaw * 4 * scale : 0), 14 * scale);
    ctx.bezierCurveTo(
      -leftCheekW * 1.04,
      -2 * scale,
      -leftCheekW * 0.96,
      -34 * scale,
      0,
      -34 * scale
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private renderFace25D(
    ctx: CanvasRenderingContext2D,
    scale: number,
    headState: Head25DState
  ): void {
    const yaw = headState.yaw;
    const pitch = headState.pitch;

    ctx.save();
    // Projeção esférica 2.5D do plano facial
    const centerX = Math.sin(yaw * 1.15) * 19 * scale;
    const centerY = (-30 + Math.sin(pitch * 1.1) * 12) * scale;
    ctx.translate(centerX, centerY);

    // Rubor delicado nas bochechas
    const blushAlpha =
      headState.expression === 'shy' || headState.expression === 'affectionate'
        ? 0.56
        : 0.28;
    ctx.fillStyle = `rgba(245, 138, 182, ${blushAlpha})`;
    const eyeSpacing = (15.5 - Math.abs(yaw) * 3.5) * scale;
    const leftScaleX = 1 - Math.max(0, -yaw) * 0.38;
    const rightScaleX = 1 - Math.max(0, yaw) * 0.38;

    ctx.beginPath();
    ctx.ellipse(-eyeSpacing - 3 * scale, 11 * scale, 6.2 * scale * leftScaleX, 3.2 * scale, 0, 0, Math.PI * 2);
    ctx.ellipse(eyeSpacing + 3 * scale, 11 * scale, 6.2 * scale * rightScaleX, 3.2 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Olhos (com foreshortening 2.5D por olho, íris, brilho e piscadas)
    const drawEye = (side: -1 | 1, horizScale: number) => {
      ctx.save();
      ctx.translate(side * eyeSpacing, 0);
      ctx.scale(horizScale, 1);

      const eyeW = 7.4 * scale;
      const eyeH = 8.6 * scale * (1 - headState.blink * 0.92);

      if (headState.expression === 'happy' || headState.expression === 'excited') {
        // Olhos sorridentes em arco fofo quando muito feliz ou piscando
        if (headState.blink > 0.65) {
          ctx.strokeStyle = '#2B1648';
          ctx.lineWidth = 2.2 * scale;
          ctx.beginPath();
          ctx.arc(0, 2 * scale, eyeW * 0.85, Math.PI * 1.15, Math.PI * 1.85);
          ctx.stroke();
          ctx.restore();
          return;
        }
      }

      if (headState.blink > 0.78) {
        ctx.strokeStyle = '#2B1648';
        ctx.lineWidth = 2.2 * scale;
        ctx.beginPath();
        ctx.moveTo(-eyeW, 1 * scale);
        ctx.quadraticCurveTo(0, 4.5 * scale, eyeW, 1 * scale);
        ctx.stroke();
        ctx.restore();
        return;
      }

      // Esclera
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(0, 0, eyeW, Math.max(1.2, eyeH), 0, 0, Math.PI * 2);
      ctx.fill();

      // Íris violeta-lavanda da Mina
      const lookX = headState.eyeLookX * 2.8 * scale;
      const lookY = headState.eyeLookY * 2.2 * scale;
      const irisGrad = ctx.createLinearGradient(0, -eyeH, 0, eyeH);
      irisGrad.addColorStop(0, '#361E68');
      irisGrad.addColorStop(0.55, '#6E46B8');
      irisGrad.addColorStop(1, '#C49BFF');

      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.ellipse(lookX, lookY, eyeW * 0.7, Math.max(1, eyeH * 0.85), 0, 0, Math.PI * 2);
      ctx.fill();

      // Pupila
      ctx.fillStyle = '#190C33';
      ctx.beginPath();
      ctx.ellipse(lookX, lookY + 0.5 * scale, eyeW * 0.34, Math.max(0.8, eyeH * 0.44), 0, 0, Math.PI * 2);
      ctx.fill();

      // Brilhos especulares duplos anime
      if (headState.blink < 0.55) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(lookX - 2.3 * scale, lookY - 2.6 * scale, 2.0 * scale, 0, Math.PI * 2);
        ctx.arc(lookX + 2.0 * scale, lookY + 2.0 * scale, 1.0 * scale, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cílios superiores expressivos
      ctx.strokeStyle = '#241240';
      ctx.lineWidth = 2.4 * scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-eyeW * 1.08, -eyeH * 0.22);
      ctx.quadraticCurveTo(0, -eyeH * 1.15, eyeW * 1.08, -eyeH * 0.32);
      ctx.stroke();

      // Sobrancelha expressiva
      let browTilt = 0;
      let browLift = 0;
      if (headState.expression === 'curious' && side === 1) browLift = -2.2 * scale;
      if (headState.expression === 'surprised') browLift = -3.2 * scale;
      if (headState.expression === 'sad' || headState.expression === 'shy') browTilt = side * -0.25;
      if (headState.expression === 'angry') browTilt = side * 0.3;

      ctx.strokeStyle = '#503282';
      ctx.lineWidth = 1.6 * scale;
      ctx.beginPath();
      ctx.moveTo(-6 * scale, -12.5 * scale + browLift - browTilt * 4 * scale);
      ctx.quadraticCurveTo(0, -14.2 * scale + browLift, 6 * scale, -12.5 * scale + browLift + browTilt * 4 * scale);
      ctx.stroke();

      ctx.restore();
    };

    drawEye(-1, leftScaleX);
    drawEye(1, rightScaleX);

    // Nariz com projeção lateral 2.5D (quando vira, forma perfil sutil)
    const noseX = yaw * 3.8 * scale;
    ctx.strokeStyle = '#AE7088';
    ctx.lineWidth = 1.3 * scale;
    ctx.beginPath();
    if (Math.abs(yaw) > 0.25) {
      const dir = Math.sign(yaw);
      ctx.moveTo(noseX, 7 * scale);
      ctx.lineTo(noseX + dir * 2.5 * scale, 11 * scale);
      ctx.lineTo(noseX, 12.2 * scale);
    } else {
      ctx.moveTo(noseX, 9.5 * scale);
      ctx.lineTo(noseX + yaw * 1.6 * scale, 11.5 * scale);
    }
    ctx.stroke();

    // Boca expressiva delicada (com abertura suave para fala)
    const mouthY = 19.5 * scale;
    ctx.strokeStyle = '#964E63';
    ctx.fillStyle = '#E06D8D';
    ctx.lineWidth = Math.max(0.6, 0.75 * scale);
    ctx.lineCap = 'round';

    const open = headState.mouthOpen;
    if (open > 0.15 || headState.expression === 'surprised') {
      const openH = Math.max(2.0 * scale, open * 4.5 * scale);
      ctx.beginPath();
      ctx.ellipse(0, mouthY, 2.8 * scale, openH * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (
      headState.expression === 'happy' ||
      headState.expression === 'smiling' ||
      headState.expression === 'excited' ||
      headState.expression === 'affectionate'
    ) {
      ctx.beginPath();
      ctx.moveTo(-5.2 * scale, mouthY - 0.8 * scale);
      ctx.quadraticCurveTo(0, mouthY + 4.2 * scale, 5.2 * scale, mouthY - 0.8 * scale);
      ctx.stroke();
    } else if (headState.expression === 'sad' || headState.expression === 'thoughtful') {
      ctx.beginPath();
      ctx.moveTo(-4 * scale, mouthY + 1.2 * scale);
      ctx.quadraticCurveTo(0, mouthY - 1.5 * scale, 4 * scale, mouthY + 1.2 * scale);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-4.2 * scale, mouthY);
      ctx.quadraticCurveTo(0, mouthY + 1.8 * scale, 4.2 * scale, mouthY);
      ctx.stroke();
    }

    ctx.restore();
  }

  private renderHairStrand(
    ctx: CanvasRenderingContext2D,
    scale: number,
    side: -1 | 1,
    yaw: number
  ): void {
    const depthScale = 1 - Math.max(0, -side * yaw) * 0.25;
    ctx.scale(depthScale, 1);

    const grad = ctx.createLinearGradient(0, 0, 0, 92 * scale);
    grad.addColorStop(0, '#7853AD');
    grad.addColorStop(0.65, '#9670D2');
    grad.addColorStop(1, '#BEA2F2');

    ctx.fillStyle = grad;
    ctx.strokeStyle = '#331A59';
    ctx.lineWidth = 1.4 * scale;

    ctx.beginPath();
    ctx.moveTo(-6 * scale, 0);
    ctx.bezierCurveTo(
      side * 12 * scale,
      28 * scale,
      side * 14 * scale,
      64 * scale,
      side * 3 * scale,
      92 * scale
    );
    ctx.bezierCurveTo(
      -side * 7 * scale,
      68 * scale,
      -side * 9 * scale,
      30 * scale,
      6 * scale,
      0
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Mecha rosa iluminada interna
    ctx.strokeStyle = 'rgba(245, 168, 213, 0.45)';
    ctx.lineWidth = 1.6 * scale;
    ctx.beginPath();
    ctx.moveTo(0, 12 * scale);
    ctx.quadraticCurveTo(side * 5 * scale, 48 * scale, side * 1.5 * scale, 78 * scale);
    ctx.stroke();
  }

  private renderHairFront25D(
    ctx: CanvasRenderingContext2D,
    scale: number,
    headState: Head25DState,
    bangsSwing: number
  ): void {
    const px = headState.yaw * 13 * scale;
    const py = headState.pitch * 6 * scale;

    ctx.save();
    ctx.translate(px, -68 * scale + py);
    ctx.rotate(bangsSwing * 0.65);

    const hairGrad = ctx.createLinearGradient(0, -8 * scale, 0, 44 * scale);
    hairGrad.addColorStop(0, '#623E98');
    hairGrad.addColorStop(0.55, '#8A63C7');
    hairGrad.addColorStop(1, '#B38EEB');

    ctx.fillStyle = hairGrad;
    ctx.strokeStyle = '#2F1952';
    ctx.lineWidth = 1.4 * scale;

    // Topo do cabelo e franja assimétrica fofa da Mina
    ctx.beginPath();
    ctx.moveTo(-38 * scale, 26 * scale);
    ctx.bezierCurveTo(-40 * scale, -8 * scale, -18 * scale, -14 * scale, 0, -13 * scale);
    ctx.bezierCurveTo(18 * scale, -14 * scale, 40 * scale, -8 * scale, 38 * scale, 26 * scale);
    ctx.lineTo(31 * scale, 34 * scale);
    ctx.quadraticCurveTo(22 * scale, 18 * scale, 16 * scale, 32 * scale);
    ctx.quadraticCurveTo(6 * scale, 14 * scale, 0, 31 * scale);
    ctx.quadraticCurveTo(-7 * scale, 14 * scale, -17 * scale, 32 * scale);
    ctx.quadraticCurveTo(-24 * scale, 18 * scale, -32 * scale, 34 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Brilho anime em faixa no topo do cabelo
    ctx.fillStyle = 'rgba(245, 224, 255, 0.34)';
    ctx.beginPath();
    ctx.ellipse(headState.yaw * 6 * scale, 7 * scale, 22 * scale, 4.5 * scale, 0.04, 0, Math.PI * 2);
    ctx.fill();

    // Presilhas icônicas em "X" da Mina
    const clipX = (22 + headState.yaw * 4) * scale;
    const clipY = 12 * scale;
    ctx.strokeStyle = '#F5A8D5';
    ctx.lineWidth = 2.6 * scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(clipX - 4.5 * scale, clipY - 4.5 * scale);
    ctx.lineTo(clipX + 4.5 * scale, clipY + 4.5 * scale);
    ctx.moveTo(clipX + 4.5 * scale, clipY - 4.5 * scale);
    ctx.lineTo(clipX - 4.5 * scale, clipY + 4.5 * scale);
    ctx.stroke();

    ctx.restore();
  }

  private drawSkeletonOverlay(
    ctx: CanvasRenderingContext2D,
    transforms: Record<string, WorldBoneTransform>
  ): void {
    ctx.save();
    for (const bone of Object.values(transforms)) {
      const isSelected = bone.id === this.selectedBoneId;
      ctx.strokeStyle = isSelected ? '#F5A8D5' : 'rgba(103, 232, 249, 0.85)';
      ctx.lineWidth = isSelected ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(bone.startX, bone.startY);
      ctx.lineTo(bone.endX, bone.endY);
      ctx.stroke();

      // Articulação de origem
      ctx.fillStyle = isSelected ? '#F5A8D5' : '#0EA5E9';
      ctx.strokeStyle = '#090514';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(bone.startX, bone.startY, isSelected ? 5.5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Ponta manipulável
      ctx.fillStyle = isSelected ? '#FDE047' : '#C4A7FF';
      ctx.beginPath();
      ctx.arc(bone.endX, bone.endY, isSelected ? 4.5 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
