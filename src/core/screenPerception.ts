import type {
  AppearancePatch,
  AppearanceSettings,
  ExpressionId,
  NavigationSection,
  OutfitId,
  ScreenPerceptionContext,
  VisualSnapshot,
} from '../types/mina';
import {
  ACCESSORY_CATALOG,
  OUTFIT_VARIATIONS,
  wardrobeController,
} from '../wardrobe/WardrobeController';
import { OUTFIT_CATALOG, resolveAvatarAsset } from './avatarEngine';
import { EXPRESSIONS_CATALOG } from './expressionsManager';

export const SECTION_LABELS: Record<NavigationSection, string> = {
  home: 'Tela inicial (quarto com balão flutuante)',
  chat: 'Painel de conversa aberto',
  code: 'Monitor de código e visualização web da Mina',
  appearance: 'Guarda-roupa e aparências',
  expressions: 'Painel de expressões e animações',
  personality: 'Painel de personalidade',
  memory: 'Painel de memória e privacidade',
  activities: 'Atividades e sugestões',
  history: 'Histórico de conversas',
  usage: 'Painel de consumo de API e tokens',
  settings: 'Configurações do sistema',
};

const DAILY_LOOK_STORAGE_KEY = 'mina.appearance.daily_pick_date';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Falha ao carregar imagem: ${src}`));
    img.src = src;
  });
}

const snapshotCache = new Map<string, VisualSnapshot>();

export function buildScreenPerceptionContext(params: {
  activeSection: NavigationSection;
  appearance: AppearanceSettings;
  activeExpression: ExpressionId;
}): ScreenPerceptionContext {
  const { activeSection, appearance, activeExpression } = params;
  const outfit = OUTFIT_CATALOG[appearance.outfitId] ?? OUTFIT_CATALOG.delicate;
  const variation =
    OUTFIT_VARIATIONS.find((v) => v.id === appearance.outfitVariationId) ??
    OUTFIT_VARIATIONS[0];
  const skin = wardrobeController.getSkinMeta(appearance.skinId);
  const expr = EXPRESSIONS_CATALOG[activeExpression] ?? EXPRESSIONS_CATALOG.normal;

  const accessoryLabels = appearance.accessories
    .map((id) => ACCESSORY_CATALOG.find((a) => a.id === id)?.label)
    .filter((label): label is string => Boolean(label));

  let localTimeLabel = 'agora';
  try {
    localTimeLabel = new Intl.DateTimeFormat('pt-BR', {
      weekday: 'long',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());
  } catch {
    localTimeLabel = 'agora';
  }

  return {
    activeSection,
    sectionLabel: SECTION_LABELS[activeSection] ?? 'Tela principal',
    outfitId: outfit.id,
    outfitName: outfit.name,
    outfitDescription: outfit.description,
    outfitVariationId: variation.id,
    outfitVariationLabel: variation.label,
    accessories: accessoryLabels,
    skinId: skin.id,
    skinLabel: skin.label,
    framing: appearance.framing,
    expression: activeExpression,
    expressionLabel: expr.label,
    localTimeLabel,
  };
}

export function shouldAttachVisualSnapshot(
  message: string,
  hasSentSnapshotThisSession: boolean
): boolean {
  if (!hasSentSnapshotThisSession) return true;
  const normalized = message.toLowerCase();
  return /tela|vendo|enxerg|olha|visual|apar[eê]nci|roupa|vestid|traje|skin|cabelo|olhos|acess[oó]ri|espelho|como (voc[eê]|vc) (est[aá]|ta|t[aá])|escolh|combina|hoje|mudar|trocar|look|cor|quarto|cen[aá]rio|matriz|led/.test(
    normalized
  );
}

/**
 * Gera uma captura compacta (256x256 JPEG) do que está na tela da Mina
 * (fundo do quarto + visual atual) para que o modelo Gemini possa enxergá-la.
 */
export async function captureMinaVisualSnapshot(
  appearance: AppearanceSettings,
  expression: ExpressionId
): Promise<VisualSnapshot | undefined> {
  const cacheKey = `${appearance.outfitId}:${appearance.outfitVariationId}:${appearance.skinId}:${appearance.framing}:${appearance.poseMode ?? 'auto'}:${expression}`;
  const cached = snapshotCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    const outfit = OUTFIT_CATALOG[appearance.outfitId] ?? OUTFIT_CATALOG.delicate;
    const skin = wardrobeController.getSkinMeta(appearance.skinId);
    const avatarAsset = resolveAvatarAsset(
      appearance.outfitId,
      appearance.framing,
      expression,
      { poseMode: appearance.poseMode }
    );

    const canvas = document.createElement('canvas');
    const size = 256;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    ctx.fillStyle = '#0B0818';
    ctx.fillRect(0, 0, size, size);

    try {
      const bgImg = await loadImage(skin.roomBgSrc ?? outfit.roomBgSrc);
      const bgScale = Math.max(size / bgImg.width, size / bgImg.height);
      const bw = bgImg.width * bgScale;
      const bh = bgImg.height * bgScale;
      ctx.drawImage(bgImg, (size - bw) / 2, (size - bh) / 2, bw, bh);
    } catch {
      // Fundo sólido lilás escuro caso falhe
    }

    ctx.fillStyle =
      appearance.skinId === 'sakura-night'
        ? 'rgba(38, 17, 51, 0.34)'
        : appearance.skinId === 'cyber-violet'
          ? 'rgba(12, 16, 48, 0.38)'
          : appearance.skinId === 'tokyo-night'
            ? 'rgba(22, 22, 30, 0.28)'
            : 'rgba(14, 10, 31, 0.24)';
    ctx.fillRect(0, 0, size, size);

    if (outfit.kind === 'led-matrix') {
      // Desenha o visor LED estilizado para representar a tela atual
      ctx.fillStyle = 'rgba(10, 14, 28, 0.92)';
      ctx.strokeStyle = '#C4A7FF';
      ctx.lineWidth = 3;
      ctx.fillRect(34, 62, 188, 132);
      ctx.strokeRect(34, 62, 188, 132);
      ctx.fillStyle = '#E5DAFF';
      ctx.fillRect(78, 108, 22, 22);
      ctx.fillRect(156, 108, 22, 22);
      ctx.fillStyle = '#F5A8D5';
      ctx.fillRect(112, 150, 32, 8);
    } else {
      const charImg = await loadImage(avatarAsset.src);
      const scale =
        appearance.framing === 'portrait'
          ? Math.max(size / charImg.width, size / charImg.height) * 1.15
          : Math.min(size / charImg.width, size / charImg.height) * 0.95;
      const dw = charImg.width * scale;
      const dh = charImg.height * scale;
      const dx = (size - dw) / 2;
      const dy = appearance.framing === 'portrait' ? 0 : size - dh;
      ctx.drawImage(charImg, dx, dy, dw, dh);
    }

    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return undefined;

    const snapshot: VisualSnapshot = {
      mimeType: 'image/jpeg',
      data: dataUrl.slice(commaIdx + 1),
    };

    if (snapshotCache.size > 12) {
      const oldest = snapshotCache.keys().next().value;
      if (oldest) snapshotCache.delete(oldest);
    }
    snapshotCache.set(cacheKey, snapshot);
    return snapshot;
  } catch {
    return undefined;
  }
}

export function getLocalDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function hasPickedDailyLookToday(): boolean {
  try {
    return window.localStorage.getItem(DAILY_LOOK_STORAGE_KEY) === getLocalDateKey();
  } catch {
    return true;
  }
}

export function markDailyLookPickedToday(): void {
  try {
    window.localStorage.setItem(DAILY_LOOK_STORAGE_KEY, getLocalDateKey());
  } catch {
    // Ignorar falha de storage
  }
}

const DAILY_LOOK_PRESETS: Array<AppearancePatch> = [
  { outfitId: 'trabalho', skinId: 'escritorio', outfitVariationId: 'default' },
  { outfitId: 'dia-a-dia', skinId: 'sala', outfitVariationId: 'default' },
  { outfitId: 'noite', skinId: 'cidade', outfitVariationId: 'default' },
  { outfitId: 'dormir', skinId: 'quarto', outfitVariationId: 'relaxed' },
  { outfitId: 'delicate', skinId: 'varanda', outfitVariationId: 'default' },
  { outfitId: 'delicate-full', skinId: 'sakura-night', outfitVariationId: 'default' },
  { outfitId: 'futuristic', skinId: 'cyber-violet', outfitVariationId: 'stage' },
  { outfitId: 'led-matrix', skinId: 'escritorio', outfitVariationId: 'stage' },
];

export function pickDailyLookPreset(currentOutfitId?: OutfitId): AppearancePatch {
  const dateKey = getLocalDateKey();
  let hash = 0;
  for (let i = 0; i < dateKey.length; i += 1) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) % 997;
  }
  const index = hash % DAILY_LOOK_PRESETS.length;
  const candidate = DAILY_LOOK_PRESETS[index];
  if (candidate.outfitId === currentOutfitId) {
    return DAILY_LOOK_PRESETS[(index + 1) % DAILY_LOOK_PRESETS.length];
  }
  return candidate;
}
