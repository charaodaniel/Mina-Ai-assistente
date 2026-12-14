import { useEffect, useRef } from 'react';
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

interface LiveMeshSpriteProps {
  src: string;
  maskKey?: string;
  alt: string;
  isPortrait: boolean;
  animationState: CharacterAnimationState;
  interactionState: InteractionState;
  activeExpression?: ExpressionId;
  temperament?: PersonalityTemperament;
  idleBodyState?: IdleBodyState;
  idleSideBias?: -1 | 1;
  listeningMicroState?: ListeningMicroState;
  listeningSideBias?: -1 | 1;
  listeningAudioLevel?: number;
  speechAmplitude: number;
  animationIntensity: AnimationIntensity;
  touchImpulse?: TouchImpulse | null;
  walkProgress?: number;
  walkStridePhase?: number;
  walkFacing?: 1 | -1;
  className?: string;
  onFallback: () => void;
}

const GRID_COLS = 44;
const GRID_ROWS = 60;

const INTENSITY_FACTOR: Record<AnimationIntensity, number> = {
  subtle: 0.6,
  normal: 1.0,
  expressive: 1.4,
};

const VERTEX_SHADER_SRC = `
  attribute vec2 a_uv;
  varying vec2 v_uv;

  uniform float u_time;
  uniform float u_intensity;
  uniform float u_talk;
  uniform float u_think;
  uniform float u_greet;
  uniform float u_react;
  uniform float u_listen;
  uniform float u_speechAmp;
  uniform float u_moodEnergy;
  uniform float u_moodCuriosity;
  uniform float u_moodShyness;
  uniform float u_moodRestless;
  uniform float u_tempo;
  uniform float u_idleLook;
  uniform float u_idleStep;
  uniform float u_idleStretch;
  uniform float u_idleLean;
  uniform float u_idleTap;
  uniform float u_idleRest;
  uniform float u_idleSide;
  uniform float u_listenTilt;
  uniform float u_listenNod;
  uniform float u_listenLean;
  uniform float u_listenPause;
  uniform float u_listenWarm;
  uniform float u_listenSide;
  uniform float u_listenAudio;
  uniform float u_touchAge;
  uniform vec2 u_touchUv;
  uniform float u_touchMode;
  uniform float u_walk;
  uniform float u_walkStride;
  uniform float u_walkFacing;

  float bell(float x, float center, float radius) {
    float d = clamp(abs(x - center) / radius, 0.0, 1.0);
    float inv = 1.0 - d;
    return inv * inv * (3.0 - 2.0 * inv);
  }

  // Onda suave com pequenas pausas naturais (sem parecer ansiosa)
  float softHoldWave(float t) {
    float s = sin(t);
    return clamp(s * 1.45, -1.0, 1.0) * (1.0 - 0.12 * s * s);
  }

  void main() {
    float u = a_uv.x;
    float v = a_uv.y;

    float t = u_time * u_tempo;

    // Máscaras anatômicas articuladas da cabeça até os pés
    float upperBody = smoothstep(0.60, 0.22, v);
    float torsoMask = smoothstep(0.66, 0.24, v);
    float waistHipMask = bell(v, 0.54, 0.18);
    float lowerBodyMask = smoothstep(0.42, 0.64, v);
    float kneeMask = bell(v, 0.74, 0.14);
    float ankleFootMask = smoothstep(0.81, 0.96, v);
    float leftSide = smoothstep(0.56, 0.35, u);
    float rightSide = smoothstep(0.44, 0.65, u);

    // Protege rosto (olhos, nariz e boca) de distorções localizadas de onda
    float faceProtect = 1.0 - bell(u, 0.5, 0.09) * bell(v, 0.145, 0.085);

    // Segurança para não cortar nas bordas laterais/topo da malha
    float edgeFade =
      smoothstep(0.0, 0.045, u) *
      smoothstep(1.0, 0.955, u) *
      smoothstep(0.0, 0.03, v);

    float dx = 0.0;
    float dy = 0.0;

    // 1. Transferência viva de peso em pé: quadris, cintura, joelhos e pés trabalham juntos
    float swaySpeed = mix(0.62, 0.95, u_talk * 0.4 + u_moodEnergy * 0.35 + u_idleTap * 0.25);
    float baseWeightShift =
      sin(t * swaySpeed) * 0.68 +
      sin(t * 0.29 + 1.35) * 0.32;
    // Estados ociosos deslocam ou desaceleram o apoio do peso de forma natural
    float weightShift = mix(
      baseWeightShift,
      u_idleSide * (0.82 + 0.18 * sin(t * 0.9)),
      clamp(u_idleStep * 0.85 + u_idleRest * 0.72 + u_idleLean * 0.35, 0.0, 0.92)
    );
    weightShift *= 1.0 - u_idleStretch * 0.45 - u_listen * 0.28 - clamp(u_walk * 0.85, 0.0, 0.85);

    // Oscilação contínua do quadril/cintura até os tornozelos (pés não ficam congelados)
    float hipSwayAmp =
      0.0085 +
      u_moodEnergy * 0.0045 +
      u_moodShyness * 0.0038 +
      u_listen * 0.002 +
      u_listenWarm * 0.0022 +
      u_idleStep * 0.0055 +
      u_idleTap * 0.0038;
    float fullStanceProfile =
      upperBody * 0.62 +
      waistHipMask * 0.95 +
      kneeMask * 0.68 +
      ankleFootMask * 0.28;
    dx += weightShift * hipSwayAmp * fullStanceProfile * (1.0 + u_talk * 0.18) * u_intensity;

    // Inclinação pélvica sutil: um lado do quadril sobe enquanto o outro relaxa
    float hipTilt =
      weightShift * (u - 0.5) * (0.022 + u_idleStep * 0.012 + u_idleRest * 0.008) *
      waistHipMask *
      u_intensity;
    dy += hipTilt;

    // Pequeno balanço alegre/elástico nos joelhos quando animada, no ritmo ocioso ou ao saudar
    float kneeSpring =
      (0.5 + 0.5 * sin(t * (2.6 + u_moodEnergy * 1.4 + u_idleTap * 1.1))) *
      (0.0025 * u_moodEnergy + 0.0045 * u_greet + 0.0022 * u_listen + 0.0034 * u_idleTap);
    dy -= kneeSpring * (kneeMask * 0.65 + torsoMask * 0.45) * u_intensity;

    // Alongamento leve e soltura (respiração funda ociosa ergue levemente ombros/tronco e estende joelhos)
    float stretchCycle = 0.5 - 0.5 * cos(t * 1.08);
    float stretchLift = u_idleStretch * stretchCycle;
    dy -= stretchLift * (0.0075 * torsoMask + 0.0042 * waistHipMask + 0.0022 * kneeMask) * u_intensity;
    // Ao descansar serena, abaixa levemente a postura e relaxa os ombros
    dy += u_idleRest * (0.0045 * torsoMask + 0.003 * waistHipMask) * u_intensity;

    // Inclinação atenta (curious-lean) e escuta empática (empathetic-lean)
    dx += u_idleLean * u_idleSide * 0.009 * (upperBody * 0.85 + waistHipMask * 0.45) * u_intensity;
    dy -= u_idleLean * 0.0035 * torsoMask * u_intensity;
    dx += (u_listenLean * u_listenSide * 0.0055 + u_listenWarm * u_listenSide * 0.0032) * (upperBody * 0.8 + waistHipMask * 0.35) * u_intensity;
    dy += u_listenLean * (-0.0028 * torsoMask + 0.0018 * waistHipMask) * u_intensity;

    // Flexão alternada das pernas e joelhos acompanhando o peso (esquerda <-> direita)
    float leftUnload = clamp(-weightShift, 0.0, 1.0);
    float rightUnload = clamp(weightShift, 0.0, 1.0);

    // Joelho da perna livre relaxa e dobra levemente para dentro/cima
    float kneeRelaxAmp = 0.0075 + u_idleStep * 0.0065;
    dx += (leftUnload * leftSide - rightUnload * rightSide) * kneeRelaxAmp * kneeMask * u_intensity;
    dy -= (leftUnload * leftSide + rightUnload * rightSide) * (0.0052 + u_idleStep * 0.0045) * kneeMask * u_intensity;

    // 1b. Pés e tornozelos vivos (descolam do chão com leveza, ajustam apoio e fazem toque sutil ao esperar)
    // Ciclo calmo de ajuste de passo / toque de ponta de pé na perna descarregada
    float stepWindow = pow(max(0.0, sin(t * 0.38 + 0.6)), 4.0);
    float gentleTap =
      (0.5 + 0.5 * sin(t * (4.4 + u_moodRestless * 2.4 + u_idleTap * 1.4))) *
      clamp(stepWindow * 0.9 + u_moodRestless * 0.42 + u_idleTap * 0.72, 0.0, 1.0);

    float stepFootBoost = u_idleStep * (0.0055 + 0.0035 * sin(t * 1.4));
    float leanHeelLift = u_idleLean * 0.0052;
    float leftFootLift =
      (leftUnload * (0.0058 + stepFootBoost + leanHeelLift) + leftUnload * gentleTap * 0.0072) *
      ankleFootMask;
    float rightFootLift =
      (rightUnload * (0.0058 + stepFootBoost + leanHeelLift) + rightUnload * gentleTap * 0.0072) *
      ankleFootMask;

    // Em timidez/carinho, os pés giram/aproximam muito sutilmente para dentro
    float shyToeTurn = u_moodShyness * (leftSide - rightSide) * 0.0055 * ankleFootMask * (0.5 + 0.5 * sin(t * 0.9));

    dy -= (leftFootLift + rightFootLift) * u_intensity;
    dx += (leftUnload * leftSide * (0.0055 + u_idleStep * 0.0055) - rightUnload * rightSide * (0.0055 + u_idleStep * 0.0055)) * ankleFootMask * u_intensity;
    dx += shyToeTurn * u_intensity;

    // 1c. CICLO COMPLETO DE CAMINHADA VIVA (PERNAS, JOELHOS, PÉS, QUADRIS, TRONCO)
    float walkCycle = u_walkStride;
    float legPhaseL = sin(walkCycle);
    float legPhaseR = -sin(walkCycle);

    // Passo e projeção alternada das pernas para frente e para trás
    float walkLegStride = (legPhaseL * leftSide + legPhaseR * rightSide) * 0.034 * lowerBodyMask;
    dx += walkLegStride * u_walk * u_intensity;

    // Flexão do joelho durante a fase de balanço (a perna que avança flexiona para cima e medial)
    float kneeLiftL = pow(max(0.0, legPhaseL), 1.25);
    float kneeLiftR = pow(max(0.0, legPhaseR), 1.25);
    dy -= (kneeLiftL * leftSide + kneeLiftR * rightSide) * 0.020 * kneeMask * u_walk * u_intensity;
    dx += (kneeLiftL * leftSide * 0.007 - kneeLiftR * rightSide * 0.007) * kneeMask * u_walk * u_intensity;

    // Elevação e desembaraço dos pés do solo (foot clearance durante a passada)
    float footLiftL = pow(max(0.0, legPhaseL), 1.45) * 0.028;
    float footLiftR = pow(max(0.0, legPhaseR), 1.45) * 0.028;
    dy -= (footLiftL * leftSide + footLiftR * rightSide) * ankleFootMask * u_walk * u_intensity;
    dx += (legPhaseL * leftSide - legPhaseR * rightSide) * 0.015 * ankleFootMask * u_walk * u_intensity;

    // Bobbing vertical do corpo (o tronco desce no contato e sobe na passagem do passo - 2x frequência)
    float walkVerticalBob = (1.0 - cos(walkCycle * 2.0)) * 0.5;
    dy -= walkVerticalBob * 0.013 * (torsoMask * 0.85 + upperBody * 0.95) * u_walk * u_intensity;

    // Balanço pélvico e transferência de peso para a perna de apoio
    float walkPelvisSway = sin(walkCycle) * 0.013;
    dx += walkPelvisSway * (waistHipMask * 0.9 + lowerBodyMask * 0.45) * u_walk * u_intensity;

    // Leve inclinação postural em S (quadril e tronco superior em balanço contínuo)
    float bodyFlowCurve =
      sin(t * swaySpeed + 0.35) * 0.72 +
      sin(t * 0.31 + 1.45) * 0.28;
    float postureLean = bodyFlowCurve * (0.0082 + u_moodShyness * 0.0032) * u_intensity;
    dx += postureLean * max(0.0, 0.58 - v) * upperBody;
    dx -= bodyFlowCurve * 0.0024 * waistHipMask * u_intensity;

    // 2. Respiração orgânica de corpo inteiro (tórax, tronco, ombros, cabeça, braços e cabelo)
    float breathRate = mix(1.62, 2.22, u_talk * 0.42 + u_moodEnergy * 0.22) * (1.0 - u_idleRest * 0.22);
    float breathIn = 0.5 - 0.5 * cos(t * breathRate);
    float breathTorsoLag = 0.5 - 0.5 * cos(t * breathRate - 0.45);
    float breathArmLag = 0.5 - 0.5 * cos(t * breathRate - 0.75);
    float breathHeadLag = 0.5 - 0.5 * cos(t * breathRate - 0.98);
    float breathCycle = clamp(breathIn + stretchLift * 0.55, 0.0, 1.35);

    float chestMask = bell(u, 0.5, 0.175) * bell(v, 0.30, 0.115);
    float ribTrunkMask = bell(u, 0.5, 0.22) * smoothstep(0.56, 0.23, v);
    float headMask = smoothstep(0.248, 0.145, v);
    float shoulderFollowMask = bell(v, 0.31, 0.125);

    // Tórax sobe e expande suavemente enquanto tronco, costelas e ombros acompanham em cascata
    dy -= breathCycle * (0.0052 + u_idleStretch * 0.0034) * chestMask * u_intensity;
    dx += (u - 0.5) * breathCycle * (0.0095 + u_idleStretch * 0.0052) * chestMask * u_intensity;
    dy -= breathTorsoLag * (0.0032 + u_idleStretch * 0.0024) * ribTrunkMask * u_intensity;
    dy -= (breathTorsoLag - 0.5) * 0.0026 * shoulderFollowMask * u_intensity;
    dx += (u - 0.5) * (breathTorsoLag - 0.5) * 0.0042 * shoulderFollowMask * u_intensity;
    // Joelhos e cintura suavizam sutilmente na expiração para dar peso vivo
    dy += (1.0 - breathIn) * 0.0018 * (waistHipMask * 0.65 + kneeMask * 0.45) * u_intensity;

    // 3. Movimento contínuo do cabelo (ondas + reação em atraso à respiração e balanço do tronco)
    float outerHair = smoothstep(0.06, 0.18, abs(u - 0.5));
    float hairBand = smoothstep(0.04, 0.14, v) * smoothstep(0.56, 0.34, v);
    float hairTips = bell(v, 0.39, 0.14) * smoothstep(0.09, 0.22, abs(u - 0.5));
    float hairMask = clamp(outerHair * hairBand + hairTips * 0.75, 0.0, 1.0) * faceProtect;

    float windEnergy = 1.0 + u_talk * 0.32 + u_greet * 0.45 + u_react * 0.5 + u_moodEnergy * 0.18;
    float hairWave1 = sin(t * 1.95 - v * 11.0 + u * 3.2);
    float hairWave2 = sin(t * 3.15 - v * 16.0 - u * 4.5) * 0.42;
    float hairGust = 0.78 + 0.22 * sin(t * 0.65 + 0.7);
    float hairBodyLagX = -sin(t * swaySpeed - 0.55) * 0.0048 - bodyFlowCurve * 0.0036;
    float hairBreathFloatY = -(breathArmLag - 0.5) * 0.0034;
    dx += ((hairWave1 + hairWave2) * 0.0076 * hairGust * windEnergy + hairBodyLagX) * hairMask * u_intensity;
    dy += (cos(t * 1.95 - v * 9.5 + u * 2.0) * 0.0022 * windEnergy + hairBreathFloatY) * hairMask * u_intensity;

    // Franja e mechas superiores leves acompanhando a respiração sem distorcer os olhos
    float bangsMask = bell(v, 0.10, 0.06) * smoothstep(0.055, 0.14, abs(u - 0.5));
    dx += (sin(t * 2.35 - v * 12.0) * 0.0025 - bodyFlowCurve * 0.0014) * bangsMask * u_intensity;
    dy += hairBreathFloatY * 0.45 * bangsMask * u_intensity;

    // 4. Olhar para os lados enquanto espera + inclinação natural de cabeça + acenos
    float px = u - 0.5;
    float py = v - 0.225;

    // Ciclo natural de olhar para os lados e voltar (reforçado no estado look-around; pausa pensativa na escuta olha de leve pro lado)
    float idleWeight = 1.0 - u_talk * 0.55 - u_listen * 0.42;
    float baseLook =
      softHoldWave(t * 0.36 + 0.4) *
      (0.55 + 0.45 * sin(t * 0.17 + 1.1)) *
      (0.65 + u_moodCuriosity * 0.55 + u_listen * 0.18);
    float dedicatedLook =
      u_idleLook * u_idleSide * (0.72 + 0.28 * sin(t * 0.95)) +
      u_listenPause * u_listenSide * 0.45;
    float lookAround = (baseLook * idleWeight + dedicatedLook * 0.75);

    // A cabeça vira suavemente como bloco sólido (sem deformar olhos/boca) e os ombros acompanham
    dx += lookAround * 0.0095 * headMask * u_intensity;
    dx += lookAround * 0.0052 * shoulderFollowMask * u_intensity;
    dy += (u - 0.5) * lookAround * 0.0085 * shoulderFollowMask * u_intensity;
    // Cabeça flutua sutilmente em resposta atrasada à respiração e balanço do tronco
    dy -= (breathHeadLag - 0.5) * 0.0032 * headMask * u_intensity;
    dx += sin(t * swaySpeed - 0.42) * 0.0022 * headMask * u_intensity;
    // Inércia suave do cabelo acompanhando a virada de cabeça
    dx -= lookAround * 0.0046 * hairMask * u_intensity;

    // Gesto periódico curioso (inclina levemente a cabeça e volta)
    float periodicPulse = pow(max(0.0, sin(t * 0.44)), 3.0) * sin(t * 0.22);
    float idleHeadAngle =
      sin(t * 0.68) * (0.024 + u_moodShyness * 0.015) +
      sin(t * breathRate - 0.85) * 0.009 +
      periodicPulse * (0.032 + u_moodCuriosity * 0.022) +
      lookAround * 0.022 +
      u_idleLean * u_idleSide * 0.044 -
      u_idleRest * u_idleSide * 0.026;
    float thinkHeadAngle = u_think * (0.048 + sin(t * 1.1) * 0.014);
    float talkHeadAngle = u_talk * (sin(t * 3.8) * 0.024 * (0.4 + u_speechAmp));
    float listenHeadAngle =
      u_listen * (
        0.014 * sin(t * 0.85) +
        u_listenTilt * u_listenSide * (0.056 + 0.014 * sin(t * 1.25) + 0.014 * u_listenAudio) +
        u_listenLean * u_listenSide * 0.022 +
        u_listenWarm * u_listenSide * 0.024 -
        u_listenPause * u_listenSide * 0.026
      );
    float walkHeadAngle = -walkPelvisSway * 0.72 + sin(walkCycle * 2.0 + 1.2) * 0.014;
    float headAngle = (idleHeadAngle + thinkHeadAngle + talkHeadAngle + listenHeadAngle + walkHeadAngle * u_walk) * u_intensity;

    float ca = cos(headAngle);
    float sa = sin(headAngle);
    float rotDx = (px * ca - py * sa) - px;
    float rotDy = (px * sa + py * ca) - py;
    dx += rotDx * headMask;
    dy += rotDy * headMask;
    // Leve inércia do cabelo lateral acompanhando a inclinação curiosa da cabeça
    dx -= (u_listenTilt * u_listenSide * 0.0048 + idleHeadAngle * 0.14) * hairMask * u_intensity;

    // Aceno expressivo de cabeça ao falar, escutar com atenção ou reagir
    float listenNodWave =
      pow(max(0.0, sin(t * 1.55)), 2.0) * sin(t * 4.6) * (0.0038 + 0.0026 * u_listenAudio);
    float talkNod =
      (u_talk * (sin(t * 5.6) * 0.0026 * (0.35 + u_speechAmp)) +
       u_listen * (sin(t * 2.1) * (0.0014 + 0.0012 * u_listenAudio) + u_listenNod * listenNodWave + u_listenWarm * sin(t * 1.8) * 0.0018 - u_listenPause * 0.0030) +
       u_idleRest * 0.0026 +
       u_react * sin(t * 7.0) * 0.004) *
      headMask *
      u_intensity;
    float walkHeadNod = (1.0 - cos(walkCycle * 2.0)) * 0.0055 * headMask * u_intensity;
    dy += (talkNod + walkHeadNod * u_walk);
    // Ombros acompanham muito sutilmente o aceno compreensivo
    dy += u_listenNod * listenNodWave * 0.35 * shoulderFollowMask * u_intensity;

    // 5. Movimento secundário de braços, mãos, barra da saia/vestido e calça/pernas
    float armMask = smoothstep(0.11, 0.24, abs(u - 0.5)) * bell(v, 0.38, 0.16);
    float hemMask = smoothstep(0.42, 0.78, v) * smoothstep(0.88, 0.68, v) * smoothstep(0.04, 0.22, abs(u - 0.5));

    // Balanço contralateral dos braços ao caminhar
    float armSwingL = -legPhaseL;
    float armSwingR = -legPhaseR;
    float armSwing = (armSwingL * leftSide + armSwingR * rightSide) * 0.048;

    float greetWave = u_greet * (0.5 + 0.5 * sin(t * 7.5)) * smoothstep(0.12, 0.38, u) * smoothstep(0.42, 0.22, v);
    float gestureWave =
      sin(t * 1.45 + 0.8) * (0.0048 + u_moodEnergy * 0.0028 + u_idleTap * 0.0032) +
      u_talk * sin(t * 3.1 + u * 2.5) * 0.0055 * (0.45 + u_speechAmp) +
      u_greet * (sin(t * 7.5) * 0.038 + 0.015);
    dx += (gestureWave + armSwing * u_walk + greetWave * 0.045) * armMask * u_intensity;
    // Braços expandem e flutuam suavemente acompanhando a respiração do tórax + alongamento
    dx += (u - 0.5) * (stretchLift * 0.026 + (breathArmLag - 0.5) * 0.012) * armMask * u_intensity;
    float armLift = (abs(armSwingL) * leftSide + abs(armSwingR) * rightSide) * 0.010 * u_walk - u_greet * 0.028 * smoothstep(0.2, 0.4, u);
    dy -= (abs(gestureWave) * 0.38 + armLift + stretchLift * 0.0045 + (breathArmLag - 0.5) * 0.0036) * armMask * u_intensity;

    // Inércia fluida do cabelo no deslocamento do passo
    float hairWalkFlow = -u_walkFacing * (0.018 + 0.010 * sin(walkCycle * 2.0 - v * 7.5));
    dx += hairWalkFlow * hairMask * u_walk * u_intensity;

    float hemFlutter =
      (sin(t * 1.95 - v * 9.0 + u * 2.8) * 0.0048 * windEnergy) +
      (weightShift * (0.0045 + u_idleStep * 0.0035)) +
      (sin(walkCycle + 0.4) * 0.024 * u_walk);
    dx += hemFlutter * hemMask * u_intensity;

    // 6. Impulso físico em tempo real ao tocar em regiões da personagem ou área vazia
    if (u_touchAge >= 0.0 && u_touchAge < 1.35) {
      float decay = exp(-u_touchAge * 3.1) * sin(min(1.0, u_touchAge * 4.2) * 3.14159);
      float pushSide = u_touchUv.x < 0.5 ? 1.0 : -1.0;

      if (u_touchMode > 0.5 && u_touchMode < 1.5) {
        // Cabelo: onda localizada + balanço animado das mechas
        float distTouch = length(vec2((u - u_touchUv.x) * 1.2, v - u_touchUv.y));
        float localHair = smoothstep(0.32, 0.0, distTouch) * hairMask;
        dx += sin(u_touchAge * 12.0 - v * 10.0) * 0.015 * decay * (hairMask * 0.55 + localHair);
        dy -= 0.0045 * decay * hairMask;
      } else if (u_touchMode >= 1.5 && u_touchMode < 2.5) {
        // Rosto: leve surpresa / recuo tímido da cabeça
        float shyAngle = pushSide * 0.048 * decay;
        float caT = cos(shyAngle);
        float saT = sin(shyAngle);
        dx += ((px * caT - py * saT) - px) * headMask + pushSide * 0.0045 * decay * headMask;
        dy += ((px * saT + py * caT) - py) * headMask;
      } else if (u_touchMode >= 2.5 && u_touchMode < 3.5) {
        // Cabeça: cafuné suave (aceno carinhoso + balanço no cabelo)
        dy += sin(u_touchAge * 7.5) * 0.006 * decay * headMask;
        dx += sin(u_touchAge * 6.5) * 0.007 * decay * hairMask;
      } else if (u_touchMode >= 3.5 && u_touchMode < 4.5) {
        // Corpo / cintura / pernas: inclinação natural, onda na saia e reajuste leve no apoio do pé
        dx += pushSide * 0.011 * decay * (upperBody * 0.75 + waistHipMask * 0.85 + kneeMask * 0.5);
        dx += sin(u_touchAge * 10.0 - v * 8.0) * 0.008 * decay * (hemMask + armMask);
        dy -= 0.007 * decay * ankleFootMask * (u_touchUv.x < 0.5 ? leftSide : rightSide);
      } else {
        // Área vazia: olhadinha curiosa inclinando cabeça e transferindo peso para o lado do toque
        float lookDir = -pushSide;
        float curAngle = lookDir * 0.044 * decay;
        float caE = cos(curAngle);
        float saE = sin(curAngle);
        dx += ((px * caE - py * saE) - px) * headMask + lookDir * 0.005 * decay * (upperBody + waistHipMask * 0.6);
        dy += ((px * saE + py * caE) - py) * headMask;
      }
    }

    // Garante que os pés nunca ultrapassem a borda inferior do quadro quando descem
    float clampedDy = min(dy, max(0.0, 0.996 - v));
    float outU = u + dx * edgeFade;
    float outV = clamp(v + clampedDy * smoothstep(0.0, 0.025, v), 0.0, 1.0);

    v_uv = a_uv;
    gl_Position = vec4(outU * 2.0 - 1.0, 1.0 - outV * 2.0, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER_SRC = `
  precision mediump float;
  varying vec2 v_uv;
  uniform sampler2D u_texture;

  void main() {
    gl_FragColor = texture2D(u_texture, v_uv);
  }
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function buildGridGeometry(): {
  uvs: Float32Array;
  indices: Uint16Array;
} {
  const cols = GRID_COLS + 1;
  const rows = GRID_ROWS + 1;
  const uvs = new Float32Array(cols * rows * 2);
  const indices = new Uint16Array(GRID_COLS * GRID_ROWS * 6);

  let vOffset = 0;
  for (let y = 0; y <= GRID_ROWS; y += 1) {
    const v = y / GRID_ROWS;
    for (let x = 0; x <= GRID_COLS; x += 1) {
      uvs[vOffset++] = x / GRID_COLS;
      uvs[vOffset++] = v;
    }
  }

  let iOffset = 0;
  for (let y = 0; y < GRID_ROWS; y += 1) {
    for (let x = 0; x < GRID_COLS; x += 1) {
      const i0 = y * cols + x;
      const i1 = i0 + 1;
      const i2 = i0 + cols;
      const i3 = i2 + 1;
      indices[iOffset++] = i0;
      indices[iOffset++] = i2;
      indices[iOffset++] = i1;
      indices[iOffset++] = i1;
      indices[iOffset++] = i2;
      indices[iOffset++] = i3;
    }
  }

  return { uvs, indices };
}

function touchRegionToMode(region: TouchRegion): number {
  switch (region) {
    case 'hair':
      return 1;
    case 'face':
      return 2;
    case 'head':
      return 3;
    case 'shoulders':
    case 'body':
    case 'other':
      return 4;
    case 'ui':
    case 'empty':
    default:
      return 0;
  }
}

function resolveMoodMotionProfile(
  expression: ExpressionId = 'normal',
  temperament: PersonalityTemperament = 'warm'
): {
  energy: number;
  curiosity: number;
  shyness: number;
  restless: number;
  tempo: number;
} {
  let energy = 0.28;
  let curiosity = 0.48;
  let shyness = 0.1;
  let restless = 0.22;

  switch (expression) {
    case 'excited':
      energy = 0.95;
      curiosity = 0.72;
      shyness = 0.05;
      restless = 0.8;
      break;
    case 'happy':
      energy = 0.72;
      curiosity = 0.62;
      shyness = 0.12;
      restless = 0.55;
      break;
    case 'smiling':
      energy = 0.45;
      curiosity = 0.52;
      shyness = 0.22;
      restless = 0.25;
      break;
    case 'affectionate':
      energy = 0.42;
      curiosity = 0.4;
      shyness = 0.68;
      restless = 0.16;
      break;
    case 'shy':
      energy = 0.16;
      curiosity = 0.35;
      shyness = 0.92;
      restless = 0.18;
      break;
    case 'curious':
      energy = 0.38;
      curiosity = 0.96;
      shyness = 0.08;
      restless = 0.32;
      break;
    case 'surprised':
      energy = 0.62;
      curiosity = 0.9;
      shyness = 0.12;
      restless = 0.45;
      break;
    case 'thoughtful':
      energy = 0.18;
      curiosity = 0.64;
      shyness = 0.06;
      restless = 0.26;
      break;
    case 'sad':
      energy = 0.06;
      curiosity = 0.2;
      shyness = 0.44;
      restless = 0.06;
      break;
    case 'sleepy':
      energy = 0.04;
      curiosity = 0.16;
      shyness = 0.24;
      restless = 0.04;
      break;
    case 'angry':
      energy = 0.55;
      curiosity = 0.38;
      shyness = 0.0;
      restless = 0.88;
      break;
    case 'normal':
    default:
      break;
  }

  let tempo = 1.0;
  if (temperament === 'playful') {
    energy = Math.min(1, energy + 0.18);
    curiosity = Math.min(1, curiosity + 0.18);
    restless = Math.min(1, restless + 0.18);
    tempo = 1.12;
  } else if (temperament === 'warm') {
    shyness = Math.min(1, shyness + 0.14);
    tempo = 0.94;
  } else if (temperament === 'calm') {
    energy *= 0.72;
    restless *= 0.55;
    curiosity = Math.max(0.2, curiosity * 0.85);
    tempo = 0.82;
  } else if (temperament === 'direct') {
    curiosity = Math.min(1, curiosity + 0.14);
    shyness *= 0.6;
    tempo = 1.04;
  }

  return { energy, curiosity, shyness, restless, tempo };
}

export function LiveMeshSprite({
  src,
  maskKey,
  alt,
  isPortrait,
  animationState,
  interactionState,
  activeExpression = 'normal',
  temperament = 'warm',
  idleBodyState = 'relaxed-stance',
  idleSideBias = 1,
  listeningMicroState = 'attentive-focus',
  listeningSideBias = 1,
  listeningAudioLevel = 0,
  speechAmplitude,
  animationIntensity,
  touchImpulse = null,
  walkProgress = 0,
  walkStridePhase = 0,
  walkFacing = 1,
  className = '',
  onFallback,
}: LiveMeshSpriteProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const liveParamsRef = useRef({
    animationState,
    interactionState,
    activeExpression,
    temperament,
    idleBodyState,
    idleSideBias,
    listeningMicroState,
    listeningSideBias,
    listeningAudioLevel,
    speechAmplitude,
    animationIntensity,
    touchImpulse,
    walkProgress,
    walkStridePhase,
    walkFacing,
  });
  const onFallbackRef = useRef(onFallback);
  onFallbackRef.current = onFallback;

  liveParamsRef.current = {
    animationState,
    interactionState,
    activeExpression,
    temperament,
    idleBodyState,
    idleSideBias,
    listeningMicroState,
    listeningSideBias,
    listeningAudioLevel,
    speechAmplitude,
    animationIntensity,
    touchImpulse,
    walkProgress,
    walkStridePhase,
    walkFacing,
  };

  const loadTextureRef = useRef<((nextSrc: string) => void) | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      powerPreference: 'low-power',
    });

    if (!gl) {
      onFallbackRef.current();
      return;
    }

    const vert = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const frag = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vert || !frag) {
      if (vert) gl.deleteShader(vert);
      if (frag) gl.deleteShader(frag);
      onFallbackRef.current();
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      onFallbackRef.current();
      return;
    }

    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      onFallbackRef.current();
      return;
    }

    gl.useProgram(program);

    const { uvs, indices } = buildGridGeometry();
    const uvBuffer = gl.createBuffer();
    const idxBuffer = gl.createBuffer();
    const texture = gl.createTexture();

    if (!uvBuffer || !idxBuffer || !texture) {
      onFallbackRef.current();
      return;
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, uvs, gl.STATIC_DRAW);
    const uvLoc = gl.getAttribLocation(program, 'a_uv');
    gl.enableVertexAttribArray(uvLoc);
    gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

    const uniforms = {
      time: gl.getUniformLocation(program, 'u_time'),
      intensity: gl.getUniformLocation(program, 'u_intensity'),
      talk: gl.getUniformLocation(program, 'u_talk'),
      think: gl.getUniformLocation(program, 'u_think'),
      greet: gl.getUniformLocation(program, 'u_greet'),
      react: gl.getUniformLocation(program, 'u_react'),
      listen: gl.getUniformLocation(program, 'u_listen'),
      speechAmp: gl.getUniformLocation(program, 'u_speechAmp'),
      moodEnergy: gl.getUniformLocation(program, 'u_moodEnergy'),
      moodCuriosity: gl.getUniformLocation(program, 'u_moodCuriosity'),
      moodShyness: gl.getUniformLocation(program, 'u_moodShyness'),
      moodRestless: gl.getUniformLocation(program, 'u_moodRestless'),
      tempo: gl.getUniformLocation(program, 'u_tempo'),
      idleLook: gl.getUniformLocation(program, 'u_idleLook'),
      idleStep: gl.getUniformLocation(program, 'u_idleStep'),
      idleStretch: gl.getUniformLocation(program, 'u_idleStretch'),
      idleLean: gl.getUniformLocation(program, 'u_idleLean'),
      idleTap: gl.getUniformLocation(program, 'u_idleTap'),
      idleRest: gl.getUniformLocation(program, 'u_idleRest'),
      idleSide: gl.getUniformLocation(program, 'u_idleSide'),
      listenTilt: gl.getUniformLocation(program, 'u_listenTilt'),
      listenNod: gl.getUniformLocation(program, 'u_listenNod'),
      listenLean: gl.getUniformLocation(program, 'u_listenLean'),
      listenPause: gl.getUniformLocation(program, 'u_listenPause'),
      listenWarm: gl.getUniformLocation(program, 'u_listenWarm'),
      listenSide: gl.getUniformLocation(program, 'u_listenSide'),
      listenAudio: gl.getUniformLocation(program, 'u_listenAudio'),
      touchAge: gl.getUniformLocation(program, 'u_touchAge'),
      touchUv: gl.getUniformLocation(program, 'u_touchUv'),
      touchMode: gl.getUniformLocation(program, 'u_touchMode'),
      walk: gl.getUniformLocation(program, 'u_walk'),
      walkStride: gl.getUniformLocation(program, 'u_walkStride'),
      walkFacing: gl.getUniformLocation(program, 'u_walkFacing'),
      texture: gl.getUniformLocation(program, 'u_texture'),
    };

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);

    let disposed = false;
    let textureReady = false;
    let imgW = 768;
    let imgH = 1024;
    let rafId = 0;

    const syncCanvasSize = () => {
      if (!container || !canvas || disposed) return;
      const boxW = Math.max(1, container.clientWidth);
      const boxH = Math.max(1, container.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (isPortrait) {
        const targetW = Math.max(1, Math.round(imgW));
        const targetH = Math.max(1, Math.round(imgH));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        canvas.style.width = '';
        canvas.style.height = '';
        gl.viewport(0, 0, targetW, targetH);
        return;
      }

      const fitScale = Math.min(boxW / imgW, boxH / imgH);
      const cssW = Math.max(1, Math.round(imgW * fitScale));
      const cssH = Math.max(1, Math.round(imgH * fitScale));
      const pixelW = Math.max(1, Math.round(cssW * dpr));
      const pixelH = Math.max(1, Math.round(cssH * dpr));

      if (canvas.width !== pixelW || canvas.height !== pixelH) {
        canvas.width = pixelW;
        canvas.height = pixelH;
      }
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      gl.viewport(0, 0, pixelW, pixelH);
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => syncCanvasSize())
        : null;
    resizeObserver?.observe(container);

    let currentImgToken = 0;

    const loadTexture = (nextSrc: string) => {
      if (disposed) return;
      currentImgToken += 1;
      const myToken = currentImgToken;
      const img = new Image();
      img.onload = () => {
        if (disposed || myToken !== currentImgToken) return;
        imgW = Math.max(1, img.naturalWidth);
        imgH = Math.max(1, img.naturalHeight);

        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          img
        );
        gl.uniform1i(uniforms.texture, 0);
        textureReady = true;
        syncCanvasSize();
      };
      img.onerror = () => {
        if (!disposed && myToken === currentImgToken && !textureReady) {
          onFallbackRef.current();
        }
      };
      img.src = nextSrc;
    };

    loadTextureRef.current = loadTexture;
    loadTexture(src);

    let elapsed = 0;
    let lastNow = performance.now();
    let smoothTalk = 0;
    let smoothThink = 0;
    let smoothGreet = 0;
    let smoothReact = 0;
    let smoothListen = 0;
    let smoothSpeech = 0;
    let smoothMoodEnergy = 0.28;
    let smoothMoodCuriosity = 0.48;
    let smoothMoodShyness = 0.1;
    let smoothMoodRestless = 0.22;
    let smoothTempo = 1.0;
    let smoothIdleLook = 0;
    let smoothIdleStep = 0;
    let smoothIdleStretch = 0;
    let smoothIdleLean = 0;
    let smoothIdleTap = 0;
    let smoothIdleRest = 0;
    let smoothIdleSide = 1;
    let smoothListenTilt = 0;
    let smoothListenNod = 0;
    let smoothListenLean = 0;
    let smoothListenPause = 0;
    let smoothListenWarm = 0;
    let smoothListenSide = 1;
    let smoothListenAudio = 0;
    let smoothWalk = 0;
    let activeTouchId = -1;
    let activeTouchStart = -10;
    let activeTouchU = 0.5;
    let activeTouchV = 0.5;
    let activeTouchMode = 0;

    const renderFrame = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      elapsed += dt;

      if (textureReady) {
        const params = liveParamsRef.current;
        if (params.touchImpulse && params.touchImpulse.id !== activeTouchId) {
          activeTouchId = params.touchImpulse.id;
          activeTouchStart = elapsed;
          activeTouchU = params.touchImpulse.u;
          activeTouchV = params.touchImpulse.v;
          activeTouchMode = touchRegionToMode(params.touchImpulse.region);
        }

        const touchAge =
          activeTouchId >= 0 ? Math.max(0, elapsed - activeTouchStart) : -1;

        const targetTalk =
          params.animationState === 'talking' ||
          params.interactionState === 'speaking'
            ? 1
            : 0;
        const targetThink =
          params.animationState === 'thinking' ||
          params.interactionState === 'thinking'
            ? 1
            : 0;
        const targetGreet = params.animationState === 'greeting' ? 1 : 0;
        const targetReact = params.animationState === 'reaction' ? 1 : 0;
        const targetListen = params.interactionState === 'listening' ? 1 : 0;
        const targetSpeech =
          params.interactionState === 'speaking' ? params.speechAmplitude : 0;

        const isPureIdle =
          params.animationState === 'idle' && params.interactionState === 'idle';
        const idleState = isPureIdle ? params.idleBodyState : 'relaxed-stance';
        const targetIdleLook = idleState === 'look-around' ? 1 : 0;
        const targetIdleStep = idleState === 'weight-shift-step' ? 1 : 0;
        const targetIdleStretch = idleState === 'deep-stretch' ? 1 : 0;
        const targetIdleLean = idleState === 'curious-lean' ? 1 : 0;
        const targetIdleTap = idleState === 'playful-tap' ? 1 : 0;
        const targetIdleRest = idleState === 'calm-rest' ? 1 : 0;
        const targetIdleSide = params.idleSideBias ?? 1;

        const isListeningActive = params.interactionState === 'listening';
        const listenMicro = isListeningActive
          ? params.listeningMicroState ?? 'attentive-focus'
          : 'attentive-focus';
        const targetListenTilt =
          isListeningActive && listenMicro === 'curious-head-tilt' ? 1 : 0;
        const targetListenNod =
          isListeningActive && listenMicro === 'soft-nod' ? 1 : 0;
        const targetListenLean =
          isListeningActive && listenMicro === 'empathetic-lean' ? 1 : 0;
        const targetListenPause =
          isListeningActive && listenMicro === 'thoughtful-pause' ? 1 : 0;
        const targetListenWarm =
          isListeningActive && listenMicro === 'warm-reassure' ? 1 : 0;
        const targetListenSide = params.listeningSideBias ?? 1;
        const targetListenAudio = isListeningActive
          ? Math.max(0, Math.min(1, params.listeningAudioLevel ?? 0))
          : 0;

        const moodProfile = resolveMoodMotionProfile(
          params.activeExpression,
          params.temperament
        );

        const blend = Math.min(1, dt * 6.5);
        const moodBlend = Math.min(1, dt * 2.8);
        const idleBlend = Math.min(1, dt * 1.65);
        const listenMicroBlend = Math.min(1, dt * 3.1);
        const listenAudioBlend = Math.min(1, dt * 9.0);
        smoothTalk += (targetTalk - smoothTalk) * blend;
        smoothThink += (targetThink - smoothThink) * blend;
        smoothGreet += (targetGreet - smoothGreet) * blend;
        smoothReact += (targetReact - smoothReact) * blend;
        smoothListen += (targetListen - smoothListen) * blend;
        smoothSpeech += (targetSpeech - smoothSpeech) * Math.min(1, dt * 12);
        smoothMoodEnergy += (moodProfile.energy - smoothMoodEnergy) * moodBlend;
        smoothMoodCuriosity +=
          (moodProfile.curiosity - smoothMoodCuriosity) * moodBlend;
        smoothMoodShyness +=
          (moodProfile.shyness - smoothMoodShyness) * moodBlend;
        smoothMoodRestless +=
          (moodProfile.restless - smoothMoodRestless) * moodBlend;
        smoothTempo += (moodProfile.tempo - smoothTempo) * moodBlend;
        smoothIdleLook += (targetIdleLook - smoothIdleLook) * idleBlend;
        smoothIdleStep += (targetIdleStep - smoothIdleStep) * idleBlend;
        smoothIdleStretch += (targetIdleStretch - smoothIdleStretch) * idleBlend;
        smoothIdleLean += (targetIdleLean - smoothIdleLean) * idleBlend;
        smoothIdleTap += (targetIdleTap - smoothIdleTap) * idleBlend;
        smoothIdleRest += (targetIdleRest - smoothIdleRest) * idleBlend;
        smoothIdleSide += (targetIdleSide - smoothIdleSide) * idleBlend;
        smoothListenTilt += (targetListenTilt - smoothListenTilt) * listenMicroBlend;
        smoothListenNod += (targetListenNod - smoothListenNod) * listenMicroBlend;
        smoothListenLean += (targetListenLean - smoothListenLean) * listenMicroBlend;
        smoothListenPause += (targetListenPause - smoothListenPause) * listenMicroBlend;
        smoothListenWarm += (targetListenWarm - smoothListenWarm) * listenMicroBlend;
        smoothListenSide += (targetListenSide - smoothListenSide) * listenMicroBlend;
        smoothListenAudio += (targetListenAudio - smoothListenAudio) * listenAudioBlend;

        const targetWalk = params.walkProgress ?? 0;
        const walkStride = params.walkStridePhase ?? 0;
        const walkFacing = params.walkFacing ?? 1;
        smoothWalk += (targetWalk - smoothWalk) * Math.min(1, dt * 7.5);

        const intensity = INTENSITY_FACTOR[params.animationIntensity] ?? 1;

        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform1f(uniforms.time, elapsed);
        gl.uniform1f(uniforms.intensity, intensity);
        gl.uniform1f(uniforms.talk, smoothTalk);
        gl.uniform1f(uniforms.think, smoothThink);
        gl.uniform1f(uniforms.greet, smoothGreet);
        gl.uniform1f(uniforms.react, smoothReact);
        gl.uniform1f(uniforms.listen, smoothListen);
        gl.uniform1f(uniforms.speechAmp, smoothSpeech);
        gl.uniform1f(uniforms.moodEnergy, smoothMoodEnergy);
        gl.uniform1f(uniforms.moodCuriosity, smoothMoodCuriosity);
        gl.uniform1f(uniforms.moodShyness, smoothMoodShyness);
        gl.uniform1f(uniforms.moodRestless, smoothMoodRestless);
        gl.uniform1f(uniforms.tempo, smoothTempo);
        gl.uniform1f(uniforms.idleLook, smoothIdleLook);
        gl.uniform1f(uniforms.idleStep, smoothIdleStep);
        gl.uniform1f(uniforms.idleStretch, smoothIdleStretch);
        gl.uniform1f(uniforms.idleLean, smoothIdleLean);
        gl.uniform1f(uniforms.idleTap, smoothIdleTap);
        gl.uniform1f(uniforms.idleRest, smoothIdleRest);
        gl.uniform1f(uniforms.idleSide, smoothIdleSide);
        gl.uniform1f(uniforms.listenTilt, smoothListenTilt);
        gl.uniform1f(uniforms.listenNod, smoothListenNod);
        gl.uniform1f(uniforms.listenLean, smoothListenLean);
        gl.uniform1f(uniforms.listenPause, smoothListenPause);
        gl.uniform1f(uniforms.listenWarm, smoothListenWarm);
        gl.uniform1f(uniforms.listenSide, smoothListenSide);
        gl.uniform1f(uniforms.listenAudio, smoothListenAudio);
        gl.uniform1f(uniforms.touchAge, touchAge);
        gl.uniform2f(uniforms.touchUv, activeTouchU, activeTouchV);
        gl.uniform1f(uniforms.touchMode, activeTouchMode);
        gl.uniform1f(uniforms.walk, smoothWalk);
        gl.uniform1f(uniforms.walkStride, walkStride);
        gl.uniform1f(uniforms.walkFacing, walkFacing);

        gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      if (!disposed) onFallbackRef.current();
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      disposed = true;
      loadTextureRef.current = null;
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      gl.deleteTexture(texture);
      gl.deleteBuffer(uvBuffer);
      gl.deleteBuffer(idxBuffer);
      gl.deleteProgram(program);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
    };
  }, [isPortrait]);

  useEffect(() => {
    loadTextureRef.current?.(src);
  }, [src]);

  const portraitClass = isPortrait
    ? 'h-full w-full object-cover object-[50%_12%] scale-[1.35] origin-top'
    : 'block max-h-full max-w-full';

  return (
    <div
      ref={containerRef}
      className={`flex h-full w-full items-end justify-center overflow-hidden ${className}`}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={alt}
        data-mina-hit-target="true"
        data-mina-mask-key={maskKey ?? src}
        data-mina-portrait={isPortrait ? '1' : '0'}
        data-mina-facing={walkFacing ? String(walkFacing) : '1'}
        className={`select-none pointer-events-none transition-opacity duration-300 ease-out drop-shadow-[0_18px_38px_rgba(11,7,24,0.72)] ${portraitClass}`}
      />
    </div>
  );
}
